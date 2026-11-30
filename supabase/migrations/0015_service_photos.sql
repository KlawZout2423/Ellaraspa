-- Elara Spa: the owner chooses a photo for each treatment on Services & prices.
-- Run in the Supabase SQL editor after 0014 (or on its own). Safe to re-run.

alter table public.services
  add column if not exists image text not null default '';

-- Small read-only helper for the guest booking page. Deliberately separate from
-- get_public_booking so it does not fight with the payment migration.
create or replace function public.get_public_booking_image(p_reference text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select s.image
  from public.bookings b
  join public.services s on s.id = b.service_id
  where b.reference = upper(trim(p_reference))
$$;

revoke all on function public.get_public_booking_image(text) from public;
grant execute on function public.get_public_booking_image(text) to anon, authenticated;
