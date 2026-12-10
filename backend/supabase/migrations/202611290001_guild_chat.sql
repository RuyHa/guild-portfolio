create table public.guild_chat_turns (
  owner uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  question text not null check (length(question) between 1 and 500),
  answer text not null,
  primary key (owner, request_id)
);
create index guild_chat_by_owner_time on public.guild_chat_turns(owner,created_at);
alter table public.guild_chat_turns enable row level security;
revoke all on public.guild_chat_turns from public, anon, authenticated;
grant select on public.guild_chat_turns to authenticated;
create policy guild_chat_read on public.guild_chat_turns for select to authenticated using (
  public.is_operator() and (owner = (select auth.uid()) or
    coalesce((select public.my_operator_account())->>'canReadLogins','false') = 'true')
);
