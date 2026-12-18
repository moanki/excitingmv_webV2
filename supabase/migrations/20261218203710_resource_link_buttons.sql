create table if not exists public.resource_link_buttons (
  id uuid primary key default gen_random_uuid(),
  label text not null check (char_length(btrim(label)) between 1 and 120),
  destination_url text not null check (char_length(destination_url) between 9 and 2048),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists resource_link_buttons_visible_order_idx
  on public.resource_link_buttons (sort_order, created_at)
  where active = true;

alter table public.resource_link_buttons enable row level security;
revoke all on public.resource_link_buttons from public, anon, authenticated;
grant all on public.resource_link_buttons to service_role;

comment on table public.resource_link_buttons is
  'Password-gated partner link destinations. Read and write only through server-side service-role code.';
