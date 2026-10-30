-- ===========================================================================
-- ELARA SPA: COMBINED MIGRATIONS (0002 through 0005)
-- Run this entire script ONCE in the Supabase SQL Editor:
-- https://supabase.com/dashboard/project/nczogjzkponenexzapor/sql/new
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. Migration 0002: Feedback, Booking Lookup & WhatsApp
-- ---------------------------------------------------------------------------
alter table public.spa_settings
  add column if not exists whatsapp text not null default '',
  add column if not exists about text not null default '',
  add column if not exists map_query text not null default '';

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text check (length(comment) <= 1000),
  created_at timestamptz not null default now()
);

alter table public.feedback enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies where tablename = 'feedback' and policyname = 'staff see feedback'
  ) then
    create policy "staff see feedback" on public.feedback
      for select using (public.is_staff());
  end if;
end $$;

grant select on public.feedback to authenticated;

create or replace function public.submit_feedback(p_reference text, p_rating int, p_comment text default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  b public.bookings;
begin
  select * into b from public.bookings where reference = upper(trim(p_reference));
  if not found then
    raise exception 'BOOKING_NOT_FOUND';
  end if;
  if b.status <> 'completed' then
    raise exception 'FEEDBACK_NOT_OPEN';
  end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'INVALID_DETAILS';
  end if;
  if exists (select 1 from public.feedback where booking_id = b.id) then
    raise exception 'FEEDBACK_EXISTS';
  end if;
  insert into public.feedback (booking_id, rating, comment)
  values (b.id, p_rating, nullif(trim(coalesce(p_comment, '')), ''));
end
$$;

grant execute on function public.submit_feedback(text, int, text) to anon, authenticated;

create or replace function public.find_booking(p_reference text, p_phone text)
returns text
language sql stable security definer set search_path = public
as $$
  select reference from public.bookings
  where reference = upper(trim(p_reference))
    and right(regexp_replace(customer_phone, '\D', '', 'g'), 7)
      = right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 7)
    and length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) >= 7
$$;

grant execute on function public.find_booking(text, text) to anon, authenticated;

create or replace function public.get_public_booking(p_reference text)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'reference', b.reference,
    'service_name', b.service_name,
    'price', b.price,
    'customer_name', b.customer_name,
    'start_at', b.start_at,
    'status', b.status,
    'has_feedback', exists (select 1 from public.feedback f where f.booking_id = b.id)
  )
  from public.bookings b
  where b.reference = upper(trim(p_reference))
$$;

-- ---------------------------------------------------------------------------
-- 2. Migration 0003: Ghana Defaults & Single Room Capacity
-- ---------------------------------------------------------------------------
alter table public.spa_settings
  alter column currency set default 'GHS',
  alter column timezone set default 'Africa/Accra',
  alter column capacity set default 2;

-- ---------------------------------------------------------------------------
-- 3. Migration 0004: Arrival Check-in Status
-- ---------------------------------------------------------------------------
alter table public.bookings drop constraint if exists bookings_status_check;

alter table public.bookings add constraint bookings_status_check
  check (status in ('confirmed', 'arrived', 'completed', 'cancelled', 'no_show'));

alter table public.bookings add column if not exists checked_in_at timestamptz;

-- ---------------------------------------------------------------------------
-- 4. Migration 0005: Owner's Real Flyer Details & 5 Brand Services
-- ---------------------------------------------------------------------------
alter table public.spa_settings
  add column if not exists phone_alt text not null default '';

update public.spa_settings set
  spa_name = 'Elara Spa & Wellness Center',
  tagline = 'Relax · Rejuvenate · Restore.',
  phone = '0248502367',
  phone_alt = '0207143662',
  whatsapp = '0248502367',
  currency = 'GHS',
  timezone = 'Africa/Accra',
  capacity = 2,
  address = 'Ho Mirage',
  map_query = 'Mirage, Ho, Ghana',
  updated_at = now()
where id = 1;

-- Deactivate older sample treatments (past bookings keep their data)
update public.services set active = false
where name in (
  'Swedish Massage',
  'Deep Tissue Massage',
  'Hot Stone Therapy',
  'Aromatherapy Massage',
  'Signature Facial',
  'Body Scrub & Wrap'
);

-- Insert the 5 official flyer services
insert into public.services (name, description, price, sort_order)
select v.name, v.description, 0, v.sort_order
from (values
  ('Massage Therapy', 'Release Tension | Restore Balance', 1),
  ('Facial Treatments', 'Healthy Skin | Natural Glow', 2),
  ('Body Treatments', 'Nourish | Rejuvenate', 3),
  ('Nail Care', 'Healthy Nails / Lasting Confidence', 4),
  ('Wellness & Relaxation', 'Mind | Body | Spirit', 5)
) as v(name, description, sort_order)
where not exists (select 1 from public.services s where s.name = v.name);

