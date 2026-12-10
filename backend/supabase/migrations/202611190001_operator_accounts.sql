alter table public.operators
  add column nickname text,
  add column password_change_required boolean not null default false;

update public.operators set nickname='마갤' where username='admin' and role='admin';

create or replace function public.is_operator() returns boolean language sql stable security definer set search_path='' as $$
  select exists(select from public.operators where user_id=auth.uid() and active and not password_change_required)
$$;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path='' as $$
  select exists(select from public.operators where user_id=auth.uid() and active and role='admin' and not password_change_required)
$$;

create function public.my_operator_account() returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('username',username,'nickname',coalesce(nickname,username),'changeRequired',password_change_required,
    'canReadLogins',username='admin' and role='admin' and not password_change_required)
  from public.operators where user_id=auth.uid() and active
$$;

create function public.operator_password_changed() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.encrypted_password is distinct from old.encrypted_password then
    update public.operators set password_change_required=false where user_id=new.id and password_change_required;
  end if;
  return new;
end
$$;
create trigger operator_password_changed after update of encrypted_password on auth.users
for each row execute function public.operator_password_changed();

create table public.operator_logins(
  session_id uuid primary key,
  user_id uuid not null,
  signed_in_at timestamptz not null,
  user_agent text
);
alter table public.operator_logins enable row level security;
revoke all on public.operator_logins from public,anon,authenticated;
create index operator_logins_time on public.operator_logins(signed_in_at desc,session_id);
create function public.record_operator_login() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if exists(select from public.operators where user_id=new.user_id and active) then
    insert into public.operator_logins values(new.id,new.user_id,coalesce(new.created_at,now()),left(new.user_agent,512));
  end if;
  return new;
end
$$;
create trigger record_operator_login after insert on auth.sessions for each row execute function public.record_operator_login();
insert into public.operator_logins
select s.id,s.user_id,s.created_at,left(s.user_agent,512) from auth.sessions s
join public.operators o on o.user_id=s.user_id where s.created_at is not null on conflict do nothing;

create function public.operator_login_history(page_offset integer default 0)
returns table(username text,nickname text,signed_in_at timestamptz,user_agent text)
language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select from public.operators o where o.user_id=auth.uid() and o.username='admin' and o.role='admin'
    and o.active and not o.password_change_required) then raise insufficient_privilege using message='관리자 전용입니다.'; end if;
  return query select o.username,coalesce(o.nickname,o.username),l.signed_in_at,l.user_agent
    from public.operator_logins l join public.operators o on o.user_id=l.user_id
    order by l.signed_in_at desc,l.session_id limit 50 offset greatest(page_offset,0);
end
$$;
revoke all on function public.record_operator_login(),public.operator_password_changed(),public.my_operator_account(),public.operator_login_history(integer) from public,anon,authenticated;
grant execute on function public.my_operator_account(),public.operator_login_history(integer) to authenticated;
