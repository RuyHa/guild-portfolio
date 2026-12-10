begin;
alter table public.guild_members drop constraint guild_members_guild_check;
alter table public.guild_members add constraint guild_members_guild_check check (guild in ('지존','좀쓴','꿀떡'));
alter table public.guild_observations drop constraint guild_observations_guild_check;
alter table public.guild_observations add constraint guild_observations_guild_check check (guild in ('지존','좀쓴','꿀떡'));
commit;
