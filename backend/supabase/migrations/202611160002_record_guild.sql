-- Separate historical record affiliation from current membership.
begin;
create or replace function public.guild_command_v1(command jsonb) returns void language plpgsql security definer set search_path='' as $$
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
   if found and p ? 'expectedGuild' and m.guild is distinct from p->>'expectedGuild' then raise exception '소속이 변경되었습니다. 다시 검수하세요.';end if;
   if found and (m.guild is distinct from p->>'guild' or m.active is distinct from coalesce((p->>'active')::boolean,true)) and not public.is_admin() then raise exception '소속·상태 변경은 관리자만 가능합니다.' using errcode='42501';end if;
   update public.guild_members set name=trim(p->>'name'),guild=p->>'guild',active=coalesce((p->>'active')::boolean,true) where id=(p->>'id')::uuid returning * into m;
   if not found then raise exception '길드원을 찾지 못했습니다.';end if;
  end if;
  insert into public.guild_member_history(member_id,name,guild,active,actor) values(m.id,m.name,m.guild,m.active,auth.uid());
 elsif k='record' then
  select * into w from public.guild_weeks where id=(p->>'weekId')::uuid for share;
  if not found or not public.is_recent_closed_week(w.start_at,w.end_at) then raise exception '마감된 최근 4주에만 등록할 수 있습니다.';end if;
  select * into m from public.guild_members where id=(p->>'memberId')::uuid and active for share;
  if not found then raise exception '활동 중인 길드원을 선택하세요.';end if;
  if jsonb_typeof(p->'entries') is distinct from 'array' or jsonb_array_length(p->'entries') not between 1 and 7 then raise exception '항목을 확인하세요.';end if;
  for e in select * from jsonb_array_elements(p->'entries') loop
   v:=null;
   if e->>'status'='participated' then
    if coalesce(e->>'value','') !~ '^\d{1,38}$' then raise exception '점수는 38자리 이하 정수 문자열이어야 합니다.';end if;
    v:=(e->>'value')::numeric;
   end if;
   insert into public.guild_observations(member_id,week_id,metric,value,status,guild,source) values(m.id,w.id,e->>'metric',v,e->>'status',coalesce(p->>'recordGuild',m.guild),left(coalesce(p->>'source','수동 입력'),200));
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


commit;
