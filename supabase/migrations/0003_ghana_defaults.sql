-- Update default settings for Ghana (GHS, Africa/Accra)
update public.spa_settings
set
  currency = 'GHS',
  timezone = 'Africa/Accra',
  address = coalesce(nullif(address, ''), 'Airport Residential Area, Accra, Ghana'),
  phone = coalesce(nullif(phone, ''), '+233 24 123 4567'),
  email = coalesce(nullif(email, ''), 'care@elaraspa.com'),
  updated_at = now()
where id = 1;

-- Update default service prices to Ghanaian Cedi (GHS)
update public.services set price = 500 where name = 'Swedish Massage';
update public.services set price = 600 where name = 'Deep Tissue Massage';
update public.services set price = 750 where name = 'Hot Stone Therapy';
update public.services set price = 550 where name = 'Aromatherapy Massage';
update public.services set price = 450 where name = 'Signature Facial';
update public.services set price = 550 where name = 'Body Scrub & Wrap';

