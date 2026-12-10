create table public.guild_member_notes (
  id uuid primary key,
  member_id uuid not null references public.guild_members(id),
  author_id uuid not null,
  author_name text not null,
  body text not null check (body ~ '[^[:space:]]'),
  created_at timestamptz not null default now()
);
create index guild_member_notes_by_member on public.guild_member_notes(member_id,created_at desc);
alter table public.guild_member_notes enable row level security;
revoke all on public.guild_member_notes from public, anon, authenticated;
grant select (id,member_id,author_name,body,created_at) on public.guild_member_notes to authenticated;
create policy operator_reads_notes on public.guild_member_notes for select to authenticated
  using (public.is_operator());

create function public.add_guild_member_note(note_id uuid, target_member uuid, note_body text)
returns void language plpgsql security definer set search_path='' as $$
declare
  writer text;
begin
  select coalesce(nullif(nickname,''),username) into strict writer from public.operators
    where user_id=auth.uid() and active and not password_change_required;
  insert into public.guild_member_notes(id,member_id,author_id,author_name,body)
    values(note_id,target_member,auth.uid(),writer,note_body)
    on conflict(id) do nothing;
  if not found and not exists(select from public.guild_member_notes
      where id=note_id and author_id=auth.uid() and member_id=target_member and body=note_body) then
    raise exception '메모 요청이 충돌했습니다.';
  end if;
end $$;
revoke all on function public.add_guild_member_note(uuid,uuid,text) from public,anon;
grant execute on function public.add_guild_member_note(uuid,uuid,text) to authenticated;
