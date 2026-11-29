alter table public.resources
  add column if not exists resort_name text not null default '',
  add column if not exists file_size_bytes bigint check (file_size_bytes >= 0),
  add column if not exists updated_at timestamptz;
