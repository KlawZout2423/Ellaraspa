-- Elara Spa: the owner's real address, plus clearing the placeholder email.
-- Run in the Supabase SQL editor after 0005_owner_details.sql (or run_all_remaining.sql).
--
-- Only placeholder values are replaced, so anything already typed into Settings is kept.

update public.spa_settings set
  address = case when address in ('', 'Ho, Volta Region, Ghana') then 'Ho Mirage' else address end,
  -- Searching "Ho Mirage" alone drops the map pin in the Volta River.
  map_query = case when map_query in ('', 'Ho, Volta Region, Ghana') then 'Mirage, Ho, Ghana' else map_query end,
  email = case when email in ('care@elaraspa.com', 'hello@elaraspa.example') then '' else email end,
  updated_at = now()
where id = 1;
