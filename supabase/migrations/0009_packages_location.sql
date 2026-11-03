-- Elara Spa: packages (read about, then call or WhatsApp to reserve), written
-- directions for the Location page, and the address shown as "Mirage, Ho".
-- Run in the Supabase SQL editor before the new code goes live. Safe to run twice.

create table if not exists public.packages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 1),
  -- A short line on the card, e.g. "For couples · 24 hours".
  label text not null default '',
  description text not null default '',
  includes text[] not null default '{}',
  price numeric(10, 2) not null default 0 check (price >= 0),
  image text not null default '',
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.packages enable row level security;

drop policy if exists "active packages are public" on public.packages;
create policy "active packages are public" on public.packages
  for select using (active or public.is_staff());

drop policy if exists "owner manages packages" on public.packages;
create policy "owner manages packages" on public.packages
  for all using (public.is_owner()) with check (public.is_owner());

grant select on public.packages to anon, authenticated;
grant insert, update, delete on public.packages to authenticated;

-- The owner's first package. Skipped if any package already exists.
insert into public.packages (name, label, description, includes, price, image, sort_order)
select
  'Elara One Day Couple Hideout',
  'For couples · 24 hours',
  'Made for anniversaries. The room is yours for a full day, and we look after everything else.',
  array['The room to yourselves for 24 hours', 'Massage', 'Breakfast, lunch and supper'],
  1200,
  '/images/candles-towels.jpg',
  1
where not exists (select 1 from public.packages);

alter table public.spa_settings
  add column if not exists directions text not null default '';

update public.spa_settings
set directions = 'In the storey building in front of Mirage Pub.'
where id = 1 and directions = '';

update public.spa_settings
set address = 'Mirage, Ho'
where address = 'Ho Mirage';
