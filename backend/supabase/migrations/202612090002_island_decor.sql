-- Public presentation only; all writes require the existing active admin role.
create table public.island_decor_settings (
 singleton boolean primary key default true check(singleton),
 version integer not null default 1,
 statue jsonb not null default '{"style":"hero","material":"gold","label":"연합의 수호자","honoreeId":null}',
 titles jsonb not null default '{}',
 prisoners jsonb not null default '[]',
 updated_at timestamptz not null default now(),
 updated_by uuid references auth.users(id)
);
alter table public.island_decor_settings enable row level security;
revoke all on public.island_decor_settings from public,anon,authenticated;
insert into public.island_decor_settings(singleton) values(true);

create function public.island_decor() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('version',version,'statue',statue,'titles',titles,'prisoners',prisoners) from public.island_decor_settings where singleton;
$$;
create function public.island_admin_state() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_admin() then raise insufficient_privilege using message='마을 관리자 권한이 필요합니다.';end if;
 return public.island_decor();
end $$;
create function public.save_island_decor(payload jsonb, expected_version integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare current_version integer; s jsonb:=payload->'statue'; t jsonb:=payload->'titles'; prisoners_input jsonb:=payload->'prisoners'; e record; member_id uuid;
begin
 if not public.is_admin() then raise insufficient_privilege using message='마을 관리자 권한이 필요합니다.';end if;
 if jsonb_typeof(payload) is distinct from 'object' or jsonb_typeof(s) is distinct from 'object' or jsonb_typeof(t) is distinct from 'object'
   or exists(select 1 from jsonb_object_keys(payload) k where k not in ('statue','titles','prisoners')) then raise exception '설정 형식을 확인하세요.';end if;
 if coalesce(s->>'style','') not in ('hero','trophy','star') or coalesce(s->>'material','') not in ('gold','bronze','stone')
   or jsonb_typeof(s->'label') is distinct from 'string' or char_length(trim(s->>'label')) not between 1 and 30
   or exists(select 1 from jsonb_object_keys(s) k where k not in ('style','material','label','honoreeId')) then raise exception '동상 설정을 확인하세요.';end if;
 if s->>'honoreeId' is not null then
   member_id:=(s->>'honoreeId')::uuid;
   if not exists(select 1 from public.guild_members where id=member_id and active) then raise exception '활동 중인 길드원을 선택하세요.';end if;
 end if;
 if (select count(*) from jsonb_each(t))>300 then raise exception '칭호 설정이 너무 많습니다.';end if;
 for e in select * from jsonb_each(t) loop
   member_id:=e.key::uuid;
   if not exists(select 1 from public.guild_members where id=member_id) then raise exception '길드원을 찾지 못했습니다.';end if;
   if jsonb_typeof(e.value) is distinct from 'object' or jsonb_typeof(e.value->'text') is distinct from 'string'
     or char_length(trim(e.value->>'text')) not between 1 and 20
     or coalesce(e.value->>'color','') not in ('gold','mint','rose','sky','violet')
     or exists(select 1 from jsonb_object_keys(e.value) k where k not in ('text','color')) then raise exception '칭호는 1~20자이며 지정된 색상을 사용해야 합니다.';end if;
 end loop;
 if jsonb_typeof(prisoners_input) is distinct from 'array' or jsonb_array_length(prisoners_input)>4 then raise exception '수감 인원은 최대 4명입니다.';end if;
 if (select count(*) from jsonb_array_elements_text(prisoners_input)) <> (select count(distinct value) from jsonb_array_elements_text(prisoners_input)) then raise exception '수감자가 중복되었습니다.';end if;
 for e in select value from jsonb_array_elements_text(prisoners_input) loop
   member_id:=e.value::uuid;
   if not exists(select 1 from public.guild_members where id=member_id and active) then raise exception '활동 중인 길드원을 선택하세요.';end if;
 end loop;
 select version into current_version from public.island_decor_settings where singleton for update;
 if expected_version is distinct from current_version then raise exception '다른 관리자가 변경했습니다. 최신 설정을 다시 불러오세요.' using errcode='40001';end if;
 update public.island_decor_settings set statue=s,titles=t,prisoners=prisoners_input,version=version+1,updated_at=now(),updated_by=auth.uid() where singleton;
 insert into public.guild_audit(actor,kind,detail) values(auth.uid(),'island_decor',jsonb_build_object('version',current_version+1));
 return public.island_decor();
end $$;
revoke all on function public.island_decor(),public.island_admin_state(),public.save_island_decor(jsonb,integer) from public,anon,authenticated;
grant execute on function public.island_decor() to anon,authenticated;
grant execute on function public.island_admin_state(),public.save_island_decor(jsonb,integer) to authenticated;

notify pgrst, 'reload schema';
