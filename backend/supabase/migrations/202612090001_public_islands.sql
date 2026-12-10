-- Public village only. No table grants, operator RPC changes, or data mutations.
create function public.island_public_state() returns jsonb
language sql stable security definer set search_path = '' as $$
 with bounds as (
   select date_trunc('week', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul' as monday
 ), weeks as (
   select w.* from public.guild_weeks w, bounds b
   where w.start_at >= b.monday - interval '28 days' and w.end_at <= b.monday
 ), observations as (
   select o.* from public.guild_observations o join weeks w on w.id=o.week_id
   where not o.invalid and o.metric in ('power','raid','war','boss','training','wanted')
 ), members as (
   select m.* from public.guild_members m
   where m.active or exists(select 1 from observations o where o.member_id=m.id)
 ), baseline as (
   select distinct on (h.member_id) h.*
   from public.guild_member_history h join members m on m.id=h.member_id, bounds b
   where h.at < b.monday - interval '28 days'
   order by h.member_id,h.at desc,h.id desc
 ), history as (
   select * from baseline
   union all
   select h.* from public.guild_member_history h join members m on m.id=h.member_id, bounds b
   where h.at >= b.monday - interval '28 days' and h.at <= now()
 )
 select jsonb_build_object(
   'members',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'guild',guild,'active',active) order by name),'[]'::jsonb) from members),
   'weeks',(select coalesce(jsonb_agg(jsonb_build_object('id',w.id,'label',to_char(w.start_at at time zone 'Asia/Seoul','YYYY-MM-DD'),'start',w.start_at,'end',w.end_at,
     'windows',(select coalesce(jsonb_object_agg(e.key,jsonb_build_object('start',e.value->>'start','end',e.value->>'end')),'{}'::jsonb)
       from jsonb_each(w.windows) e where e.key in ('power','raid','war','boss','training','wanted'))
   ) order by w.start_at),'[]'::jsonb) from weeks w),
   'observations',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'memberId',member_id,'weekId',week_id,'metric',metric,'value',value::text,'status',status,'observedAt',observed_at,'guild',guild,'invalid',false,'source','',
     'raw',jsonb_build_object('membership',case when raw_values->>'membership'='신규' then '신규' else null end))),'[]'::jsonb) from observations),
   'history',(select coalesce(jsonb_agg(jsonb_build_object('memberId',member_id,'name',name,'guild',guild,'active',active,'at',at) order by at),'[]'::jsonb) from history),
   'blacklist','[]'::jsonb,'audit','[]'::jsonb
 );
$$;
revoke all on function public.island_public_state() from public;
grant execute on function public.island_public_state() to anon,authenticated;
comment on function public.island_public_state() is 'Public read-only village: current roster and last four completed KST weeks; no management data.';
notify pgrst, 'reload schema';
