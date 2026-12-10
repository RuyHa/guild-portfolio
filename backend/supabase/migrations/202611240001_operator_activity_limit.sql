lock table public.operator_logins, public.operator_visits in share row exclusive mode;

create view public.operator_activity_events as
select user_id, session_id as id, signed_in_at as at, user_agent, '로그인'::text as kind from public.operator_logins
union all
select user_id, visit_id, visited_at, user_agent, '접속' from public.operator_visits;
revoke all on public.operator_activity_events from public, anon, authenticated;

create index operator_login_by_user on public.operator_logins(user_id,signed_in_at desc,session_id desc);
create index operator_visit_by_user on public.operator_visits(user_id,visited_at desc,visit_id desc);

create function public.trim_operator_activity(target uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(target::text, 24));
  with expired as materialized (
    select id,kind from public.operator_activity_events where user_id=target
    order by at desc,id desc,kind desc offset 20
  ), trimmed_logins as (
    delete from public.operator_logins l using expired e
    where l.user_id=target and e.kind='로그인' and l.session_id=e.id
  )
  delete from public.operator_visits v using expired e
    where v.user_id=target and e.kind='접속' and v.visit_id=e.id;
end $$;

create function public.limit_operator_activity() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  perform public.trim_operator_activity(new.user_id);
  return new;
end $$;
revoke all on function public.trim_operator_activity(uuid),public.limit_operator_activity() from public,anon,authenticated;
create trigger limit_operator_logins after insert on public.operator_logins for each row execute function public.limit_operator_activity();
create trigger limit_operator_visits after insert on public.operator_visits for each row execute function public.limit_operator_activity();
select public.trim_operator_activity(user_id) from (select distinct user_id from public.operator_activity_events) users;

create function public.operator_activity_by_user() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select from public.operators where user_id=auth.uid() and username='admin'
    and role='admin' and active and not password_change_required) then raise insufficient_privilege; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'username',o.username,'nickname',coalesce(o.nickname,o.username),'events',coalesce(a.events,'[]'::jsonb)
    ) order by a.latest desc nulls last,o.username),'[]'::jsonb)
    from public.operators o left join lateral (
      select max(at) latest,jsonb_agg(jsonb_build_object('id',id,'kind',kind,'at',at,'agent',user_agent)
        order by at desc,id desc,kind desc) events from public.operator_activity_events where user_id=o.user_id
    ) a on true);
end $$;
revoke all on function public.operator_activity_by_user() from public,anon;
grant execute on function public.operator_activity_by_user() to authenticated;
