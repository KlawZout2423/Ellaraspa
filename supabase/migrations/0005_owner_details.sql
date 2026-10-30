-- Elara Spa: the owner's real details and services, from the logo and flyers.
-- Run in the Supabase SQL editor after 0004_arrival_checkin_status.sql.
--
-- Only placeholder values are replaced, so anything the owner has already typed
-- into Settings or Services is kept.

alter table public.spa_settings
  add column if not exists phone_alt text not null default '';

update public.spa_settings set
  spa_name = case when spa_name in ('', 'Elara Spa') then 'Elara Spa & Wellness Center' else spa_name end,
  tagline = case
    when tagline in ('', 'A sanctuary for rest and renewal') then 'Relax · Rejuvenate · Restore.'
    else tagline end,
  phone = case when phone in ('', '+233 24 123 4567', '+234 800 000 0000') then '0248502367' else phone end,
  phone_alt = case when phone_alt = '' then '0207143662' else phone_alt end,
  whatsapp = case when whatsapp in ('+233241234567', '+234 800 000 0000') then '' else whatsapp end,
  email = case when email in ('care@elaraspa.com', 'hello@elaraspa.example') then '' else email end,
  address = case
    when address in ('', 'Airport Residential Area, Accra, Ghana', '12 Admiralty Way, Lekki Phase 1, Lagos') then 'Ho Mirage'
    else address end,
  -- Searching "Ho Mirage" alone drops the map pin in the Volta River.
  map_query = case
    when map_query in ('', 'Airport Residential Area, Accra, Ghana', 'Admiralty Way, Lekki Phase 1, Lagos') then 'Mirage, Ho, Ghana'
    else map_query end,
  about = case when about like 'Elara was born from a simple idea%' then '' else about end,
  updated_at = now()
where id = 1;

-- The sample treatments stop being offered. Past bookings keep their own copy of
-- the name and price, so nothing already booked changes.
update public.services set active = false
where name in (
  'Swedish Massage',
  'Deep Tissue Massage',
  'Hot Stone Therapy',
  'Aromatherapy Massage',
  'Signature Facial',
  'Body Scrub & Wrap'
);

-- The flyers give no prices. A price of 0 shows customers "Ask for price" until the
-- owner enters the real one under Services.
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
