-- One calendar per database, shared by authenticated operators.
begin;
create table public.guild_calendar (
 id boolean primary key default true check(id),
 events jsonb not null default '[]', rules jsonb not null default '[]',
 version integer not null default 0,
 updated_at timestamptz not null default now(), actor uuid references auth.users(id)
);
alter table public.guild_calendar enable row level security;
revoke all on public.guild_calendar from anon, authenticated;
create function public.guild_calendar_state() returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not public.is_operator() then raise exception '운영진 권한이 필요합니다.' using errcode='42501';end if;
 return (select jsonb_build_object('events',events,'rules',rules,'version',version) from public.guild_calendar where id);
end;$$;
create function public.save_guild_calendar(payload jsonb, expected_version integer) returns void language plpgsql security definer set search_path='' as $$
declare item jsonb; v integer;
begin
 if not public.is_admin() then raise exception '일정 변경은 관리자만 가능합니다.' using errcode='42501';end if;
 if jsonb_typeof(payload->'events') is distinct from 'array' or jsonb_typeof(payload->'rules') is distinct from 'array' then raise exception '일정 형식 오류';end if;
 if jsonb_array_length(payload->'events')>1000 or jsonb_array_length(payload->'rules')<>2 then raise exception '일정 개수를 확인하세요.';end if;
 for item in select value from jsonb_array_elements(payload->'events') loop
  if coalesce(item->>'id','')='' or coalesce(item->>'kind','') not in ('토벌전','대항전','보스 대전','수련장','현상수배')
   or coalesce(item->>'start','') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$' or coalesce(item->>'end','') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$'
   or (item->>'start')::timestamp >= (item->>'end')::timestamp then raise exception '일정 시작·종료를 확인하세요.';end if;
 end loop;
 if (select count(distinct value->>'id') from jsonb_array_elements(payload->'events'))<>jsonb_array_length(payload->'events') then raise exception '일정 ID 중복';end if;
 if (select count(distinct value->>'kind') from jsonb_array_elements(payload->'rules'))<>2 then raise exception '반복 콘텐츠 중복';end if;
 for item in select value from jsonb_array_elements(payload->'rules') loop
  if coalesce(item->>'kind','') not in ('토벌전','대항전') or coalesce(item->>'day','') !~ '^[0-6]$' or coalesce(item->>'endDay','') !~ '^[0-6]$'
   or coalesce(item->>'time','') !~ '^([01]\d|2[0-3]):[0-5]\d$' or coalesce(item->>'endTime','') !~ '^([01]\d|2[0-3]):[0-5]\d$' then raise exception '반복 일정 형식 오류';end if;
 end loop;
 perform pg_advisory_xact_lock(hashtextextended('guild_calendar',0));
 select version into v from public.guild_calendar where id for update;
 if expected_version is distinct from coalesce(v,0) then raise exception '다른 운영진이 일정을 변경했습니다. 새로고침 후 다시 확인하세요.';end if;
 insert into public.guild_calendar(id,events,rules,version,actor) values(true,payload->'events',payload->'rules',1,auth.uid())
 on conflict(id) do update set events=excluded.events,rules=excluded.rules,version=guild_calendar.version+1,updated_at=now(),actor=auth.uid();
end;$$;
revoke all on function public.guild_calendar_state() from public;
revoke all on function public.save_guild_calendar(jsonb,integer) from public;
grant execute on function public.guild_calendar_state(),public.save_guild_calendar(jsonb,integer) to authenticated;
commit;
