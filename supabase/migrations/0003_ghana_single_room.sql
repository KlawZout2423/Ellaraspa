-- Elara Spa: Ghana (cedis, Accra time) and one private treatment room (1 guest at a time).
-- Run in the Supabase SQL editor after 0002_feedback_contact.sql.
--
-- Only values still at the old Nigerian placeholders are replaced, so anything the
-- owner has already typed into Settings or Services is kept.

-- ---------------------------------------------------------------------------
-- Currency, timezone, capacity
-- ---------------------------------------------------------------------------
alter table public.spa_settings
  alter column currency set default 'GHS',
  alter column timezone set default 'Africa/Accra',
  alter column capacity set default 1;

comment on column public.spa_settings.capacity is
  'How many guests can be treated at the same time (one private treatment room, 1 guest at a time).';

update public.spa_settings set
  currency = 'GHS',
  timezone = 'Africa/Accra',
  -- One private room: at most 1 appointment in the same hour.
  capacity = 1,
  phone = case when phone in ('', '+234 800 000 0000') then '+233 24 123 4567' else phone end,
  whatsapp = case when whatsapp in ('', '+234 800 000 0000') then '+233241234567' else whatsapp end,
  address = case
    when address in ('', '12 Admiralty Way, Lekki Phase 1, Lagos') then 'Airport Residential Area, Accra, Ghana'
    else address end,
  map_query = case
    when map_query in ('', 'Admiralty Way, Lekki Phase 1, Lagos') then 'Airport Residential Area, Accra, Ghana'
    else map_query end,
  updated_at = now()
where id = 1;

-- ---------------------------------------------------------------------------
-- Prices: the original sample prices were in naira. Replace them with sample
-- cedi prices, but only where the owner hasn't changed them yet.
-- ---------------------------------------------------------------------------
update public.services s set price = v.ghs
from (values
  ('Swedish Massage', 25000, 350),
  ('Deep Tissue Massage', 30000, 420),
  ('Hot Stone Therapy', 35000, 480),
  ('Aromatherapy Massage', 28000, 380),
  ('Signature Facial', 22000, 300),
  ('Body Scrub & Wrap', 26000, 360)
) as v(name, ngn, ghs)
where s.name = v.name and s.price = v.ngn;

-- Existing bookings keep the price they were booked at (sample bookings made before this
-- change will show naira-sized amounts in cedis).
--
-- Existing bookings keep their exact moment in time. Accra is one hour behind Lagos, so a
-- booking made at "10:00" under Lagos time now shows as 09:00. Check upcoming bookings:
--   select reference, customer_name, start_at at time zone 'Africa/Accra' as accra_time
--   from public.bookings where start_at > now() and status <> 'cancelled' order by start_at;
