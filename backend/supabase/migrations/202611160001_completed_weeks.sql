-- Closed Mon-Sun cycles, last four only. Preserve all historical observations.
begin;
create or replace function public.is_recent_closed_week(s timestamptz,e timestamptz) returns boolean language sql stable set search_path='' as $$
 select e<=date_trunc('week',now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul'
 and s>=(date_trunc('week',now() at time zone 'Asia/Seoul')-interval '4 weeks') at time zone 'Asia/Seoul'
 and e=s+interval '7 days' and s=(date_trunc('week',s at time zone 'Asia/Seoul') at time zone 'Asia/Seoul')
$$;
create or replace function public.ensure_completed_weeks() returns void language plpgsql security definer set search_path='' as $$
declare boundary timestamptz:=date_trunc('week',now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';s timestamptz;e timestamptz;
begin
 if not public.is_operator() then raise exception '운영진 권한이 필요합니다.' using errcode='42501';end if;
 perform pg_advisory_xact_lock(987111);
 for i in 1..4 loop
  s:=boundary-i*interval '7 days';e:=s+interval '7 days';
  if not exists(select 1 from public.guild_weeks w where w.start_at=s and w.end_at=e) then
   if exists(select 1 from public.guild_weeks w where w.start_at<e and w.end_at>s) then raise exception '기존 평가 기간이 월~일 기간과 겹칩니다. 기간 설정을 확인하세요.';end if;
   insert into public.guild_weeks(label,start_at,end_at) values(to_char(s at time zone 'Asia/Seoul','MM월 DD일'),s,e);
  end if;
 end loop;
end $$;
revoke all on function public.ensure_completed_weeks() from public,anon;
grant execute on function public.ensure_completed_weeks() to authenticated;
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
create or replace function public.guild_command(command jsonb) returns void language plpgsql security definer set search_path='' as $$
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
   if p->>'observedAt' is not null and (p->>'observedAt')::timestamptz>now() then raise exception '촬영 시각은 현재 이전이어야 합니다.';end if;
   captured:=w.end_at-interval '1 millisecond';
   -- Serialize writes per member while identifying precisely the rows added by this command.
   perform pg_advisory_xact_lock(hashtextextended(coalesce(p->>'memberId',''),1));
   select coalesce(array_agg(id),'{}'::uuid[]) into oldids from public.guild_observations where member_id=(p->>'memberId')::uuid;
  end if;
  perform public.guild_command_v1(command||jsonb_build_object('payload',p));
  if k='record' then
   update public.guild_observations set observed_at=captured,time_basis=case when p->>'observedAt' is null then 'registered' else 'captured' end,image_hash=left(coalesce(p->>'imageHash',''),128),raw_values=coalesce(p->'raw','{}'::jsonb)||jsonb_build_object('capturedAt',p->>'observedAt') where member_id=(p->>'memberId')::uuid and not (id=any(oldids));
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

commit;
