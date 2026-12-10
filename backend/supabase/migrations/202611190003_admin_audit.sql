create or replace function public.guild_state() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare can_view_audit boolean := public.is_admin() and exists(
 select from public.operators where user_id=auth.uid() and username='admin'
);
begin
 if not public.is_operator() then raise exception '운영진 권한이 필요합니다.' using errcode='42501';end if;
 return jsonb_build_object(
 'rules',(select coalesce(jsonb_agg(jsonb_build_object('version',version,'effective',effective,'capacity',capacity) order by effective),'[]'::jsonb) from public.guild_rules),
 'role',(select role from public.operators where user_id=auth.uid()),
 'history',(select coalesce(jsonb_agg(jsonb_build_object('memberId',member_id,'name',name,'guild',guild,'active',active,'at',at) order by at),'[]'::jsonb) from public.guild_member_history),
 'placements',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'at',at,'actor',coalesce(author_label,(select username from public.operators where user_id=guild_placements.actor)),'from',from_date,'to',to_date,'rule',rule,'choices',choices,'done',done,'evidence',case when can_view_audit then evidence else evidence-'audit' end) order by at desc),'[]'::jsonb) from public.guild_placements),
 'members',(select coalesce(jsonb_agg(to_jsonb(m) order by name),'[]'::jsonb) from public.guild_members m),
 'weeks',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'label',label,'start',start_at,'end',end_at,'windows',windows) order by start_at),'[]'::jsonb) from public.guild_weeks),
 'observations',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'memberId',member_id,'weekId',week_id,'metric',metric,'value',value::text,'status',status,'observedAt',observed_at,'guild',guild,'invalid',invalid,'source',source,'registeredAt',registered_at,'timeBasis',time_basis,'imageHash',image_hash,'raw',raw_values)),'[]'::jsonb) from public.guild_observations),
 'blacklist',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'reason',reason,'date',coalesce(reference_date,to_char(registered_at at time zone 'Asia/Seoul','YYYY-MM-DD')),'active',active,'source',source,'category',category)),'[]'::jsonb) from public.guild_blacklist),
 'audit',case when can_view_audit then (select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'at',a.at,'actor',o.username,'kind',a.kind,'detail',a.detail::text) order by a.at desc),'[]'::jsonb) from (select * from public.guild_audit order by at desc limit 500) a join public.operators o on o.user_id=a.actor) else '[]'::jsonb end);
end $$;
