-- Retire contribution; retain all other content observations.
begin;
delete from public.guild_observations where metric = 'contribution';
alter table public.guild_observations drop constraint guild_observations_metric_check;
alter table public.guild_observations add constraint guild_observations_metric_check check (metric in ('power','raid','war','boss','training','wanted'));
commit;
