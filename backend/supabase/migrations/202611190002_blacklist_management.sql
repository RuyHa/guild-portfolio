begin;
alter function public.guild_command(jsonb) rename to guild_command_before_blacklist;
revoke all on function public.guild_command_before_blacklist(jsonb) from public,anon,authenticated;
do $$ begin
  if exists(select from pg_roles where rolname='service_role') then
    revoke all on function public.guild_command_before_blacklist(jsonb) from service_role;
  end if;
end $$;

create function public.guild_command(command jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare
  kind text := command->>'kind';
  payload jsonb := command->'payload';
  req uuid := (command->>'requestId')::uuid;
  previous public.guild_requests;
  entry public.guild_blacklist;
  nickname text := trim(payload->>'name');
begin
  if kind is null or kind not in ('blacklist','blacklist_delete') then
    perform public.guild_command_before_blacklist(command);
    return;
  end if;
  if not public.is_operator() then raise exception '운영진 권한이 필요합니다.' using errcode='42501'; end if;
  if kind='blacklist_delete' and not (public.is_admin() and exists(
    select from public.operators where user_id=auth.uid() and username='admin'
  )) then raise exception 'admin 계정만 삭제할 수 있습니다.' using errcode='42501'; end if;
  if req is null or jsonb_typeof(payload) is distinct from 'object' then raise exception '잘못된 요청'; end if;
  perform pg_advisory_xact_lock(hashtextextended(req::text,0));
  select * into previous from public.guild_requests where id=req;
  if found then
    if previous.actor<>auth.uid() or previous.command<>command then raise exception '중복 요청 ID 충돌'; end if;
    return;
  end if;
  if kind='blacklist_delete' then
    delete from public.guild_blacklist where id=(payload->>'id')::uuid returning * into entry;
  elsif payload->>'id' is null then
    perform pg_advisory_xact_lock(hashtextextended(lower(normalize(nickname)),11));
    if exists(select from public.guild_blacklist where lower(normalize(trim(name)))=lower(normalize(nickname))) then
      raise exception '이미 등록 이력이 있는 닉네임입니다.';
    end if;
    insert into public.guild_blacklist(name,reason,category,source,reference_date,active)
    values(nickname,left(coalesce(payload->>'reason',''),2000),left(coalesce(payload->>'category','기타'),80),
      left(coalesce(payload->>'source',''),500),payload->>'date',coalesce((payload->>'active')::boolean,true))
    returning * into entry;
  else
    update public.guild_blacklist set reason=left(coalesce(payload->>'reason',reason),2000),
      active=coalesce((payload->>'active')::boolean,active), reference_date=coalesce(payload->>'date',reference_date),
      source=left(coalesce(payload->>'source',source),500),category=left(coalesce(payload->>'category',category),80)
    where id=(payload->>'id')::uuid returning * into entry;
  end if;
  if entry.id is null then raise exception '기록을 찾지 못했습니다.'; end if;
  if nullif(payload->>'date','') is not null then perform (payload->>'date')::date; end if;
  insert into public.guild_audit(actor,kind,detail) values(auth.uid(),kind,payload||jsonb_build_object('id',entry.id,'name',entry.name));
  insert into public.guild_requests(id,actor,command) values(req,auth.uid(),command);
end $$;
revoke all on function public.guild_command(jsonb) from public,anon;
grant execute on function public.guild_command(jsonb) to authenticated;
commit;
