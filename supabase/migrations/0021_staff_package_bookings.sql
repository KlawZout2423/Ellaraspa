-- 0021_staff_package_bookings.sql
--
-- Allows signed-in staff (owner or receptionist) to book active spa packages
-- for walk-ins and phone bookings in the back office, without changing the
-- public `create_booking` flow or online Hubtel checkout.
--
-- Apply in the Supabase SQL editor after 0020_corporate_discounts.sql.
-- Safe to run more than once.

alter table public.bookings
  add column if not exists package_id uuid references public.packages(id) on delete set null;

create or replace function public.create_staff_package_booking(
  p_package_id uuid,
  p_start_at timestamptz,
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text default null,
  p_notes text default null
)
returns jsonb
language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  pkg public.packages;
  v_name text := trim(coalesce(p_customer_name, ''));
  v_phone text := trim(coalesce(p_customer_phone, ''));
  v_email text := nullif(lower(trim(coalesce(p_customer_email, ''))), '');
  v_notes text := nullif(trim(coalesce(p_notes, '')), '');
  v_room smallint;
  v_ref text;
  v_id uuid;
begin
  if not public.is_staff() then
    raise exception 'NOT_ALLOWED';
  end if;

  select * into pkg from public.packages where id = p_package_id and active;
  if not found then
    raise exception 'SERVICE_UNAVAILABLE';
  end if;

  if length(v_name) < 2 or length(v_name) > 100
     or v_phone !~ '^\+?[0-9 ()-]{7,20}$'
     or (v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')
     or length(coalesce(v_notes, '')) > 500 then
    raise exception 'INVALID_DETAILS';
  end if;

  v_room := public.assign_room(p_start_at);

  loop
    v_ref := public.gen_booking_reference();
    exit when not exists (select 1 from public.bookings where reference = v_ref);
  end loop;

  insert into public.bookings (
    reference, service_id, package_id, service_name, price,
    original_price, discount_amount,
    customer_name, customer_phone, customer_email, notes,
    start_at, end_at, room, source, created_by,
    payment_required
  ) values (
    v_ref, null, pkg.id, pkg.name, pkg.price,
    pkg.price, 0,
    v_name, v_phone, v_email, v_notes,
    p_start_at, p_start_at + interval '1 hour', v_room,
    'staff', auth.uid(),
    false
  )
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'reference', v_ref);
end
$$;

revoke all on function public.create_staff_package_booking(uuid, timestamptz, text, text, text, text) from public, anon;
grant execute on function public.create_staff_package_booking(uuid, timestamptz, text, text, text, text) to authenticated;
