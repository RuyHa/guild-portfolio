-- Local-only development period. No real roster or blacklist is seeded.
-- Production periods must be configured after confirming game content schedules.
insert into public.guild_weeks(label,start_at,end_at)
select '로컬 테스트 주차',date_trunc('week',now()),date_trunc('week',now())+interval '7 days'
where not exists(select 1 from public.guild_weeks);
