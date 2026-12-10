create table public.operator_visits (
  user_id uuid not null,
  visit_id uuid not null,
  visited_at timestamptz not null default now(),
  user_agent text,
  primary key (user_id,visit_id)
);
alter table public.operator_visits enable row level security;
revoke all on public.operator_visits from public,anon,authenticated;
create index operator_visits_time on public.operator_visits(visited_at desc);

create function public.record_operator_visit(visit_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not exists(select from public.operators where user_id=auth.uid() and active) then
    raise insufficient_privilege;
  end if;
  insert into public.operator_visits(user_id,visit_id,user_agent)
  values(auth.uid(),$1,left(current_setting('request.headers',true)::jsonb->>'user-agent',512))
  on conflict do nothing;
end $$;

create or replace function public.operator_access_history(page_offset integer default 0)
returns table(username text,nickname text,signed_in_at timestamptz,user_agent text,event_kind text)
language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select from public.operators o where o.user_id=auth.uid() and o.username='admin'
      and o.role='admin' and o.active and not o.password_change_required) then raise insufficient_privilege; end if;
  return query select o.username,coalesce(o.nickname,o.username),e.at,e.agent,e.kind
    from (select l.user_id,l.signed_in_at as at,l.user_agent as agent,'로그인'::text as kind,session_id as id from public.operator_logins l
          union all select v.user_id,v.visited_at,v.user_agent,'접속',v.visit_id from public.operator_visits v) e
    join public.operators o on o.user_id=e.user_id order by e.at desc,e.id,e.user_id limit 50 offset greatest(page_offset,0);
end $$;
revoke all on function public.record_operator_visit(uuid), public.operator_access_history(integer) from public,anon;
grant execute on function public.record_operator_visit(uuid), public.operator_access_history(integer) to authenticated;
