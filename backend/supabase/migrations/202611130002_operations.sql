-- Operations v2: additive, no deletion of existing records.
alter table public.guild_weeks add column windows jsonb not null default '{}'::jsonb;
alter table public.guild_observations add column registered_at timestamptz not null default now(), add column time_basis text not null default 'registered' check(time_basis in ('registered','captured')), add column image_hash text not null default '', add column raw_values jsonb;
update public.guild_observations set registered_at=observed_at;
alter table public.guild_blacklist add column source text not null default '',add column category text not null default '미분류',add column reference_date text;
create table public.guild_rules(version text not null,effective date primary key,capacity integer not null check(capacity between 1 and 200),actor uuid not null references auth.users);
alter table public.guild_rules enable row level security; revoke all on public.guild_rules from anon,authenticated;
create table public.guild_placements(id uuid primary key default gen_random_uuid(),at timestamptz not null default now(),actor uuid not null references auth.users,author_label text,from_date date not null,to_date date not null,rule text not null,choices jsonb not null,done jsonb not null default '[]'::jsonb,evidence jsonb not null,check(to_date>=from_date));
alter table public.guild_placements enable row level security;
revoke all on public.guild_placements from anon,authenticated;
alter function public.guild_command(jsonb) rename to guild_command_v1;
revoke all on function public.guild_command_v1(jsonb) from public,anon,authenticated;
create or replace function public.guild_state() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_operator() then raise exception '운영진 권한이 필요합니다.' using errcode='42501';end if;
 return jsonb_build_object(
 'rules',(select coalesce(jsonb_agg(jsonb_build_object('version',version,'effective',effective,'capacity',capacity) order by effective),'[]'::jsonb) from public.guild_rules),
 'role',(select role from public.operators where user_id=auth.uid()),
 'history',(select coalesce(jsonb_agg(jsonb_build_object('memberId',member_id,'name',name,'guild',guild,'active',active,'at',at) order by at),'[]'::jsonb) from public.guild_member_history),
 'placements',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'at',at,'actor',coalesce(author_label,(select username from public.operators where user_id=guild_placements.actor)),'from',from_date,'to',to_date,'rule',rule,'choices',choices,'done',done,'evidence',evidence) order by at desc),'[]'::jsonb) from public.guild_placements),
 'members',(select coalesce(jsonb_agg(to_jsonb(m) order by name),'[]'::jsonb) from public.guild_members m),
 'weeks',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'label',label,'start',start_at,'end',end_at,'windows',windows) order by start_at),'[]'::jsonb) from public.guild_weeks),
 'observations',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'memberId',member_id,'weekId',week_id,'metric',metric,'value',value::text,'status',status,'observedAt',observed_at,'guild',guild,'invalid',invalid,'source',source,'registeredAt',registered_at,'timeBasis',time_basis,'imageHash',image_hash,'raw',raw_values)),'[]'::jsonb) from public.guild_observations),
 'blacklist',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'reason',reason,'date',coalesce(reference_date,to_char(registered_at at time zone 'Asia/Seoul','YYYY-MM-DD')),'active',active,'source',source,'category',category)),'[]'::jsonb) from public.guild_blacklist),
 'audit',(select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'at',a.at,'actor',o.username,'kind',a.kind,'detail',a.detail::text) order by a.at desc),'[]'::jsonb) from (select * from public.guild_audit order by at desc limit 500) a join public.operators o on o.user_id=a.actor));
end $$;

create function public.guild_command(command jsonb) returns void language plpgsql security definer set search_path='' as $$
declare p jsonb:=command->'payload';k text:=command->>'kind';req uuid:=(command->>'requestId')::uuid;
 oldcmd jsonb;oldactor uuid;child jsonb;w public.guild_weeks;entry jsonb;win jsonb;captured timestamptz;mid uuid;oldids uuid[];plan public.guild_placements;target text;start_time timestamptz;end_time timestamptz;
begin
 if not public.is_operator() then raise exception '운영진 권한이 필요합니다.' using errcode='42501';end if;
 if req is null or p is null then raise exception '잘못된 요청';end if;
 perform pg_advisory_xact_lock(hashtextextended(req::text,0));
 select r.command,r.actor into oldcmd,oldactor from public.guild_requests r where r.id=req;
 if found then if oldactor<>auth.uid() or oldcmd<>command then raise exception '중복 요청 ID 충돌';end if;return;end if;
 if k in ('period','snapshot','placement_done','rule') and not public.is_admin() then raise exception '관리자 권한이 필요합니다.' using errcode='42501';end if;
 if k='batch' then
  if jsonb_typeof(p->'commands') is distinct from 'array' or jsonb_array_length(p->'commands') not between 1 and 500 then raise exception '일괄 입력 항목을 확인하세요.';end if;
  for child in select * from jsonb_array_elements(p->'commands') loop
   if child->>'kind' not in ('member','record','action','blacklist') or child->>'kind' is null then raise exception '허용되지 않은 일괄 작업';end if;
   perform public.guild_command(child);
  end loop;
 elsif k='rule' then
  if (p->>'effective')::date<(now() at time zone 'Asia/Seoul')::date or length(trim(coalesce(p->>'version','')))=0 then raise exception '향후 적용일과 버전을 입력하세요.';end if;
  insert into public.guild_rules(version,effective,capacity,actor) values(left(p->>'version',80),(p->>'effective')::date,(p->>'capacity')::integer,auth.uid());
 elsif k='period' then
  start_time:=(p->>'start')::timestamptz;end_time:=(p->>'end')::timestamptz;
  if start_time is null or end_time is null or end_time<=start_time or length(trim(coalesce(p->>'label','')))=0 then raise exception '기간을 확인하세요.';end if;
  perform pg_advisory_xact_lock(987111);
  if exists(select 1 from public.guild_weeks old cross join (values ('raid'),('war')) as metric(key)
    where coalesce((old.windows->metric.key->>'start')::timestamptz,old.start_at)<coalesce((p->'windows'->metric.key->>'end')::timestamptz,end_time)
    and coalesce((old.windows->metric.key->>'end')::timestamptz,old.end_at)>coalesce((p->'windows'->metric.key->>'start')::timestamptz,start_time)) then raise exception '동일 콘텐츠 입력 기간이 겹칩니다.';end if;
  for entry in select value from jsonb_each(coalesce(p->'windows','{}'::jsonb)) loop
   if entry->>'start' is null or entry->>'end' is null or (entry->>'start')::timestamptz<start_time or (entry->>'end')::timestamptz>end_time or (entry->>'end')::timestamptz<=(entry->>'start')::timestamptz then raise exception '콘텐츠 일정은 입력 기간 안이어야 합니다.';end if;
  end loop;
  insert into public.guild_weeks(label,start_at,end_at,windows) values(left(p->>'label',80),start_time,end_time,coalesce(p->'windows','{}'::jsonb));
 elsif k='snapshot' then
  if (p->>'from')::date is null or (p->>'to')::date is null or (p->>'from')::date>(p->>'to')::date or jsonb_typeof(p->'choices') is distinct from 'array' or jsonb_array_length(p->'choices') not between 1 and 200 then raise exception '배치 기간과 대상을 확인하세요.';end if;
  if (select count(distinct value->>'memberId') from jsonb_array_elements(p->'choices'))<>jsonb_array_length(p->'choices') then raise exception '배치 대상 중복';end if;
  for entry in select * from jsonb_array_elements(p->'choices') loop
   if entry->>'target' is null or entry->>'target' not in ('지존','좀쓴') or length(trim(coalesce(entry->>'reason','')))=0 or not exists(select 1 from public.guild_members where id=(entry->>'memberId')::uuid and active) then raise exception '배치 대상과 검토 사유를 확인하세요.';end if;
  end loop;
  insert into public.guild_placements(actor,from_date,to_date,rule,choices,evidence) values(auth.uid(),(p->>'from')::date,(p->>'to')::date,coalesce((select version from public.guild_rules where effective<=(p->>'to')::date order by effective desc limit 1),'range-v1'),p->'choices',public.guild_state()-'placements');
 elsif k='placement_done' then
  select * into plan from public.guild_placements where id=(p->>'id')::uuid for update;
  if not found then raise exception '배치안을 찾지 못했습니다.';end if;
  select value->>'target' into target from jsonb_array_elements(plan.choices) where value->>'memberId'=p->>'memberId';
  if target is null then raise exception '배치 대상이 아닙니다.';end if;
  if not (plan.done ? (p->>'memberId')) then
   perform public.guild_command(jsonb_build_object('kind','action','requestId',gen_random_uuid(),'payload',jsonb_build_object('id',p->>'memberId','action',target)));
   update public.guild_placements set done=done||jsonb_build_array(p->>'memberId') where id=plan.id;
  end if;
 else
  if k='record' then
   if p->>'memberId' is null and p->>'memberName' is not null then
    select id into mid from public.guild_members where name=p->>'memberName' and active;
    p:=p||jsonb_build_object('memberId',mid);
   end if;
   select * into w from public.guild_weeks where id=(p->>'weekId')::uuid;
   if not found then raise exception '기간을 확인하세요.';end if;
   captured:=coalesce((p->>'observedAt')::timestamptz,now());
   if captured>now() or captured<w.start_at then raise exception '관측 시각은 현재 평가 기간 안의 과거 시각이어야 합니다.';end if;
   for entry in select * from jsonb_array_elements(p->'entries') loop
    win:=w.windows->(entry->>'metric');
    if p->>'observedAt' is not null and win is not null and (captured<(win->>'start')::timestamptz or captured>=(win->>'end')::timestamptz) then raise exception '촬영 시각이 해당 콘텐츠 기간 밖입니다.';end if;
    if win is not null and (now()<(win->>'start')::timestamptz or now()>=(win->>'end')::timestamptz) then raise exception '콘텐츠 입력 기간이 아닙니다.';end if;
   end loop;
   -- Serialize writes per member while identifying precisely the rows added by this command.
   perform pg_advisory_xact_lock(hashtextextended(coalesce(p->>'memberId',''),1));
   select coalesce(array_agg(id),'{}'::uuid[]) into oldids from public.guild_observations where member_id=(p->>'memberId')::uuid;
  end if;
  perform public.guild_command_v1(command||jsonb_build_object('payload',p));
  if k='record' then
   update public.guild_observations set observed_at=captured,time_basis=case when p->>'observedAt' is null then 'registered' else 'captured' end,image_hash=left(coalesce(p->>'imageHash',''),128),raw_values=p->'raw' where member_id=(p->>'memberId')::uuid and not (id=any(oldids));
  elsif k='blacklist' then
   if nullif(p->>'date','') is not null then perform (p->>'date')::date;end if;
   update public.guild_blacklist set active=coalesce((p->>'active')::boolean,active),source=left(coalesce(p->>'source',source),500),category=left(coalesce(p->>'category',category),80),reference_date=coalesce(p->>'date',reference_date) where (p->>'id' is not null and id=(p->>'id')::uuid) or (p->>'id' is null and name=p->>'name' and registered_at=now());
  end if;
  -- Keep the externally received command for consistent retries after name resolution.
  update public.guild_requests set command=guild_command.command where id=req;
  return;
 end if;
 insert into public.guild_audit(actor,kind,detail) values(auth.uid(),k,p);
 insert into public.guild_requests(id,actor,command) values(req,auth.uid(),command);
end $$;
revoke all on function public.guild_command(jsonb) from public,anon;
grant execute on function public.guild_command(jsonb) to authenticated;
