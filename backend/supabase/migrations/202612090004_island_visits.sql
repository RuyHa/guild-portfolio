-- Aggregate page openings only; no visitor identity, IP, cookie or session stored.
create table public.island_daily_visits (
 visit_date date primary key,
 total bigint not null default 0 check (total >= 0)
);
alter table public.island_daily_visits enable row level security;
revoke all on public.island_daily_visits from public, anon, authenticated;

-- Only the server selects the KST date. Callers can read today or add exactly one.
create function public.island_visit_count(p_record boolean default false)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
 today_kst date := (statement_timestamp() at time zone 'Asia/Seoul')::date;
 visits bigint;
begin
 if p_record is true then
   insert into public.island_daily_visits as counter(visit_date,total)
   values(today_kst,1)
   on conflict(visit_date) do update set total=counter.total+1
   returning total into visits;
 else
   select total into visits from public.island_daily_visits where visit_date=today_kst;
 end if;
 return jsonb_build_object('date',today_kst,'total',coalesce(visits,0)::text);
end $$;
revoke all on function public.island_visit_count(boolean) from public, anon, authenticated;
grant execute on function public.island_visit_count(boolean) to anon, authenticated;
notify pgrst, 'reload schema';
