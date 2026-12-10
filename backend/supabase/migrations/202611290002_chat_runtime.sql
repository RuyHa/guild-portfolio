create function public.guild_chat_rooms()
returns table(owner uuid, nickname text, username text)
language sql stable security definer set search_path = '' as $$
  select t.owner, coalesce(o.nickname, o.username, t.owner::text), o.username
  from public.guild_chat_turns t left join public.operators o on o.user_id = t.owner
  where public.my_operator_account()->>'username' = 'admin'
    and public.my_operator_account()->>'canReadLogins' = 'true'
  group by t.owner, o.nickname, o.username order by max(t.created_at) desc;
$$;
revoke all on function public.guild_chat_rooms() from public, anon;
grant execute on function public.guild_chat_rooms() to authenticated;

-- Concurrent edge instances must not generate two answers for one operator.
create table public.guild_chat_leases (
  owner uuid primary key references auth.users(id) on delete cascade,
  lease uuid not null, until_at timestamptz not null
);
alter table public.guild_chat_leases enable row level security;
revoke all on public.guild_chat_leases from public, anon, authenticated;
grant select, insert, update, delete on public.guild_chat_leases to service_role;
grant select, insert on public.guild_chat_turns to service_role;

create function public.claim_guild_chat(p_owner uuid,p_lease uuid) returns boolean
language sql set search_path = '' as $$
  with claimed as (
    insert into public.guild_chat_leases as l values (p_owner,p_lease,now()+interval '7 minutes')
    on conflict (owner) do update set lease=excluded.lease, until_at=excluded.until_at
    where l.until_at <= now() returning 1
  ) select exists(select from claimed);
$$;
revoke all on function public.claim_guild_chat(uuid,uuid) from public, anon, authenticated;
grant execute on function public.claim_guild_chat(uuid,uuid) to service_role;
