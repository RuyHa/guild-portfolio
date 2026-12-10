create function public.member_note_comments() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', n.id, 'member_id', n.member_id, 'body', n.body,
    'author_name', n.author_name, 'created_at', n.created_at,
    'can_delete', n.author_id=o.user_id or (o.username='admin' and o.role='admin')
  ) order by n.created_at desc,n.id),'[]'::jsonb)
  from public.guild_member_notes n join public.operators o on o.user_id=auth.uid()
  where o.active and not o.password_change_required
$$;

create function public.delete_guild_member_note(note_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  delete from public.guild_member_notes n using public.operators o
    where n.id=note_id and o.user_id=auth.uid() and o.active and not o.password_change_required
    and (n.author_id=o.user_id or (o.username='admin' and o.role='admin'));
  if not found then raise exception '삭제할 수 없는 메모입니다.' using errcode='42501'; end if;
end $$;

revoke all on function public.member_note_comments(),public.delete_guild_member_note(uuid) from public,anon;
grant execute on function public.member_note_comments(),public.delete_guild_member_note(uuid) to authenticated;
