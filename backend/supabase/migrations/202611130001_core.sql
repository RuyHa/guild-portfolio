-- All writes are restricted to checked, transactional RPC commands.
create table public.operators (
 user_id uuid primary key references auth.users(id),
 username text not null unique check(username ~ '^[a-z0-9_.-]{3,40}$'),
 role text not null default 'operator' check(role in ('admin','operator')),
 active boolean not null default true
);
create function public.is_operator() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.operators where user_id=auth.uid() and active)
$$;
create function public.is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.operators where user_id=auth.uid() and active and role='admin')
$$;
create table public.guild_members(id uuid primary key default gen_random_uuid(), name text not null unique check(length(trim(name)) between 1 and 40), guild text not null check(guild in ('지존','좀쓴')), active boolean not null default true);
create table public.guild_weeks(id uuid primary key default gen_random_uuid(),label text not null,start_at timestamptz not null,end_at timestamptz not null,check(end_at>start_at));
-- Explicit periods, configured only once real content schedules are confirmed.
create table public.guild_observations(
 id uuid primary key default gen_random_uuid(),member_id uuid not null references public.guild_members,week_id uuid not null references public.guild_weeks,
 metric text not null check(metric in ('power','raid','war','contribution','boss','training','wanted')),
 value numeric(38,0),status text not null check(status in ('participated','absent','unknown','not_open')),
 observed_at timestamptz not null default now(),guild text not null check(guild in ('지존','좀쓴')),
 invalid boolean not null default false,source text not null,
 check(value is null or value>=0),check((status='participated' and value is not null) or (status<>'participated' and value is null)),check(metric<>'power' or status='participated')
);
create index observation_member_week on public.guild_observations(member_id,week_id,metric) where not invalid;
create table public.guild_blacklist(id uuid primary key default gen_random_uuid(),name text not null check(length(trim(name)) between 1 and 40),reason text not null default '',registered_at timestamptz not null default now(),active boolean not null default true);
create table public.guild_audit(id uuid primary key default gen_random_uuid(),actor uuid not null references auth.users,at timestamptz not null default now(),kind text not null,detail jsonb not null);
create table public.guild_requests(id uuid primary key,actor uuid not null references auth.users,command jsonb not null,at timestamptz not null default now());
create table public.guild_member_history(id uuid primary key default gen_random_uuid(),member_id uuid not null references public.guild_members,name text not null,guild text not null,active boolean not null,at timestamptz not null default now(),actor uuid not null references auth.users);
create table public.ocr_usage(id uuid primary key default gen_random_uuid(),actor uuid not null references auth.users,at timestamptz not null default now());

do $$ declare t text; begin
 foreach t in array array['operators','guild_members','guild_weeks','guild_observations','guild_blacklist','guild_audit','guild_requests','guild_member_history','ocr_usage'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from anon, authenticated',t);
 end loop;
end $$;
-- No broad table grants; RPC returns only intended fields, with explicit operator checks.
create function public.guild_state() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_operator() then raise exception '운영진 권한이 필요합니다.' using errcode='42501';end if;
 return jsonb_build_object(
 'members',(select coalesce(jsonb_agg(to_jsonb(m) order by name),'[]'::jsonb) from public.guild_members m),
 'weeks',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'label',label,'start',start_at,'end',end_at) order by start_at),'[]'::jsonb) from public.guild_weeks),
 'observations',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'memberId',member_id,'weekId',week_id,'metric',metric,'value',value::text,'status',status,'observedAt',observed_at,'guild',guild,'invalid',invalid,'source',source)),'[]'::jsonb) from public.guild_observations),
 'blacklist',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'reason',reason,'date',to_char(registered_at at time zone 'Asia/Seoul','YYYY-MM-DD'),'active',active)),'[]'::jsonb) from public.guild_blacklist),
 'audit',(select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'at',a.at,'actor',o.username,'kind',a.kind,'detail',a.detail::text) order by a.at desc),'[]'::jsonb) from (select * from public.guild_audit order by at desc limit 500) a join public.operators o on o.user_id=a.actor));
end $$;

create function public.guild_command(command jsonb) returns void language plpgsql security definer set search_path='' as $$
declare p jsonb:=command->'payload';k text:=command->>'kind';m public.guild_members;w public.guild_weeks;e jsonb;req uuid:=(command->>'requestId')::uuid;v numeric;oldcmd jsonb;oldactor uuid;
begin
 if not public.is_operator() then raise exception '운영진 권한이 필요합니다.' using errcode='42501';end if;
 if req is null or p is null then raise exception '잘못된 요청';end if;
 -- The lock serializes duplicate retries before their record is committed.
 perform pg_advisory_xact_lock(hashtextextended(req::text,0));
 select r.command,r.actor into oldcmd,oldactor from public.guild_requests r where id=req;
 if found then if oldactor<>auth.uid() or oldcmd<>command then raise exception '중복 요청 ID 충돌';end if;return;end if;
 if k='member' then
  if p->>'id' is null then
   insert into public.guild_members(name,guild) values(trim(p->>'name'),p->>'guild') returning * into m;
  else
   select * into m from public.guild_members where id=(p->>'id')::uuid for update;
   if found and (m.guild is distinct from p->>'guild' or m.active is distinct from coalesce((p->>'active')::boolean,true)) and not public.is_admin() then raise exception '소속·상태 변경은 관리자만 가능합니다.' using errcode='42501';end if;
   update public.guild_members set name=trim(p->>'name'),guild=p->>'guild',active=coalesce((p->>'active')::boolean,true) where id=(p->>'id')::uuid returning * into m;
   if not found then raise exception '길드원을 찾지 못했습니다.';end if;
  end if;
  insert into public.guild_member_history(member_id,name,guild,active,actor) values(m.id,m.name,m.guild,m.active,auth.uid());
 elsif k='record' then
  select * into w from public.guild_weeks where id=(p->>'weekId')::uuid for share;
  if not found or now()<w.start_at or now()>=w.end_at then raise exception '현재 열려 있는 주차에만 등록할 수 있습니다.';end if;
  select * into m from public.guild_members where id=(p->>'memberId')::uuid and active for share;
  if not found then raise exception '활동 중인 길드원을 선택하세요.';end if;
  if jsonb_typeof(p->'entries') is distinct from 'array' or jsonb_array_length(p->'entries') not between 1 and 7 then raise exception '항목을 확인하세요.';end if;
  for e in select * from jsonb_array_elements(p->'entries') loop
   v:=null;
   if e->>'status'='participated' then
    if coalesce(e->>'value','') !~ '^\d{1,38}$' then raise exception '점수는 38자리 이하 정수 문자열이어야 합니다.';end if;
    v:=(e->>'value')::numeric;
   end if;
   insert into public.guild_observations(member_id,week_id,metric,value,status,guild,source) values(m.id,w.id,e->>'metric',v,e->>'status',m.guild,left(coalesce(p->>'source','수동 입력'),200));
  end loop;
 elsif k='invalidate' then
  if not public.is_admin() then raise exception '정정은 관리자만 가능합니다.' using errcode='42501';end if;
  if length(trim(coalesce(p->>'reason','')))=0 then raise exception '정정 사유가 필요합니다.';end if;
  update public.guild_observations set invalid=true where id=(p->>'id')::uuid;
  if not found then raise exception '기록을 찾지 못했습니다.';end if;
 elsif k='blacklist' then
  if p->>'id' is null then insert into public.guild_blacklist(name,reason) values(trim(p->>'name'),left(coalesce(p->>'reason',''),2000));
  else update public.guild_blacklist set reason=left(coalesce(p->>'reason',''),2000),active=coalesce((p->>'active')::boolean,true) where id=(p->>'id')::uuid;if not found then raise exception '기록을 찾지 못했습니다.';end if;end if;
 elsif k='action' then
  if not public.is_admin() then raise exception '길드 조치는 관리자만 가능합니다.' using errcode='42501';end if;
  if p->>'action'='강퇴' then update public.guild_members set active=false where id=(p->>'id')::uuid returning * into m;
  elsif p->>'action' in ('지존','좀쓴') then update public.guild_members set guild=p->>'action' where id=(p->>'id')::uuid returning * into m;
  else raise exception '잘못된 조치';end if;
  if m.id is null then raise exception '길드원을 찾지 못했습니다.';end if;
  insert into public.guild_member_history(member_id,name,guild,active,actor) values(m.id,m.name,m.guild,m.active,auth.uid());
 else raise exception '지원하지 않는 작업입니다.';
 end if;
 insert into public.guild_audit(actor,kind,detail) values(auth.uid(),k,p);
 insert into public.guild_requests(id,actor,command) values(req,auth.uid(),command);
end $$;

-- Called with the user's JWT before an image is sent to the paid provider.
create function public.reserve_ocr() returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_operator() then raise exception '운영진 권한이 필요합니다.' using errcode='42501';end if;
 perform pg_advisory_xact_lock(7788123);
 if (select count(*) from public.ocr_usage where at>now()-interval '1 day')>=100 then raise exception '일일 OCR 한도 초과';end if;
 if (select count(*) from public.ocr_usage where actor=auth.uid() and at>now()-interval '1 minute')>=5 then raise exception '잠시 후 다시 시도하세요.';end if;
 insert into public.ocr_usage(actor) values(auth.uid());
end $$;
revoke all on function public.is_operator(),public.is_admin(),public.guild_state(),public.guild_command(jsonb),public.reserve_ocr() from public,anon;
grant execute on function public.is_operator(),public.is_admin(),public.guild_state(),public.guild_command(jsonb),public.reserve_ocr() to authenticated;
