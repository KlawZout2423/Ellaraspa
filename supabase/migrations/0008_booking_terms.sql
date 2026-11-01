-- Elara Spa: record that an online guest agreed to the Terms & Conditions.
-- Run in the Supabase SQL editor after 0007_launch_features.sql, BEFORE the new booking screens go live.
-- Safe to run twice.

alter table public.bookings
  add column if not exists terms_accepted_at timestamptz,
  add column if not exists terms_version text;

-- The old six-argument function must go, or two versions would answer the same call.
drop function if exists public.create_booking(uuid, timestamptz, text, text, text, text);

-- Public + staff booking entry point. Online (non-staff) callers must say which
-- version of the terms they agreed to; staff phone bookings may leave it out.
create or replace function public.create_booking(
  p_service_id uuid,
  p_start_at timestamptz,
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text default null,
  p_notes text default null,
  p_terms_version text default null
)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  svc public.services;
  v_staff boolean := public.is_staff();
  v_name text := trim(coalesce(p_customer_name, ''));
  v_phone text := trim(coalesce(p_customer_phone, ''));
  v_email text := nullif(lower(trim(coalesce(p_customer_email, ''))), '');
  v_notes text := nullif(trim(coalesce(p_notes, '')), '');
  v_terms text := nullif(trim(coalesce(p_terms_version, '')), '');
  v_room smallint;
  v_ref text;
  v_id uuid;
begin
  select * into svc from public.services where id = p_service_id and active;
  if not found then
    raise exception 'SERVICE_UNAVAILABLE';
  end if;

  if not v_staff and v_terms is null then
    raise exception 'TERMS_REQUIRED';
  end if;

  if length(v_name) < 2 or length(v_name) > 100
     or v_phone !~ '^\+?[0-9 ()-]{7,20}$'
     or (v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')
     or length(coalesce(v_notes, '')) > 500 then
    raise exception 'INVALID_DETAILS';
  end if;

  -- Light protection against spam from the public form.
  if not v_staff and (
    select count(*) from public.bookings
    where customer_phone = v_phone and status = 'confirmed' and start_at > now()
  ) >= 3 then
    raise exception 'TOO_MANY_BOOKINGS';
  end if;

  v_room := public.assign_room(p_start_at);

  loop
    v_ref := public.gen_booking_reference();
    exit when not exists (select 1 from public.bookings where reference = v_ref);
  end loop;

  insert into public.bookings (
    reference, service_id, service_name, price,
    customer_name, customer_phone, customer_email, notes,
    start_at, end_at, room, source, created_by,
    terms_version, terms_accepted_at
  ) values (
    v_ref, svc.id, svc.name, svc.price,
    v_name, v_phone, v_email, v_notes,
    p_start_at, p_start_at + interval '1 hour', v_room,
    case when v_staff then 'staff' else 'online' end,
    case when v_staff then auth.uid() end,
    v_terms, case when v_terms is not null then now() end
  )
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'reference', v_ref);
end
$$;

grant execute on function public.create_booking(uuid, timestamptz, text, text, text, text, text) to anon, authenticated;
