-- Elara Spa: customer feedback, booking lookup and WhatsApp contact.
-- Run in the Supabase SQL editor after 0001_init.sql.

alter table public.spa_settings
  add column whatsapp text not null default '',
  add column about text not null default '',
  add column map_query text not null default '';

-- ---------------------------------------------------------------------------
-- Feedback: one per completed booking
-- ---------------------------------------------------------------------------
create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text check (length(comment) <= 1000),
  created_at timestamptz not null default now()
);

alter table public.feedback enable row level security;
create policy "staff see feedback" on public.feedback
  for select using (public.is_staff());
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

-- Customers look a booking up with its reference plus the phone number it was made with.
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

-- Public booking view now says whether feedback was left.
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

-- Placeholder details so the site looks complete. Replace them in Settings.
update public.spa_settings set
  phone = case when phone = '' then '+234 800 000 0000' else phone end,
  whatsapp = '+234 800 000 0000',
  email = case when email = '' then 'hello@elaraspa.example' else email end,
  address = case when address = '' then '12 Admiralty Way, Lekki Phase 1, Lagos' else address end,
  map_query = 'Admiralty Way, Lekki Phase 1, Lagos',
  about = 'Elara was born from a simple idea: everyone deserves an hour that belongs only to them. Our therapists combine time-honoured massage techniques with natural, locally sourced botanicals to help you rest, recover and feel like yourself again.'
where id = 1;
