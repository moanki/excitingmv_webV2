alter table public.resources
  add column if not exists access_level text not null default 'partner'
  constraint resources_access_level_check check (access_level in ('public', 'partner'));
