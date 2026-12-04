-- 0019_checkout_recovery.sql
--
-- Checkout recovery for Hubtel hosted checkout:
-- 1. Stores `payment_checkout_url` on the booking so a live pending checkout can
--    be resumed instead of creating a duplicate reference.
-- 2. Updates `begin_booking_payment` to clear `payment_checkout_url` on a fresh attempt.
-- 3. Extends `record_booking_checkout` to persist `payment_checkout_url`.
--
-- Apply in the Supabase SQL editor after 0018_unpaid_booking_expiry.sql.
-- Safe to run more than once.

alter table public.bookings
  add column if not exists payment_checkout_url text;

create or replace function public.begin_booking_payment(
  p_reference text,
  p_client_reference text,
  p_amount numeric
)
returns jsonb
language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  b public.bookings;
  v_client text := upper(trim(coalesce(p_client_reference, '')));
begin
  select * into b from public.bookings
  where reference = upper(trim(p_reference)) for update;

  if not found then
    raise exception 'PAYMENT_NOT_FOUND';
  end if;
  if not b.payment_required or b.source <> 'online' then
    raise exception 'PAYMENT_NOT_AVAILABLE';
  end if;
  if b.status <> 'confirmed' or b.start_at <= now() then
    raise exception 'PAYMENT_WINDOW_CLOSED';
  end if;
  -- `expired` is cancelled by the sweep, so only fresh or failed attempts may start.
  if b.payment_status not in ('none', 'failed') then
    raise exception 'PAYMENT_ALREADY_STARTED';
  end if;
  if p_amount is null or p_amount <> b.price then
    raise exception 'PAYMENT_AMOUNT_MISMATCH';
  end if;
  if v_client = '' or length(v_client) > 32 then
    raise exception 'PAYMENT_REFERENCE_INVALID';
  end if;
  if exists (select 1 from public.bookings
             where payment_client_reference = v_client and reference <> b.reference) then
    raise exception 'PAYMENT_REFERENCE_USED';
  end if;

  update public.bookings set
    payment_status = 'pending',
    payment_client_reference = v_client,
    payment_checkout_id = null,
    payment_checkout_url = null,
    payment_transaction_id = null,
    payment_order_id = null,
    payment_attempts = payment_attempts + 1,
    payment_amount = p_amount,
    payment_initiated_at = now(),
    payment_paid_at = null,
    payment_failed_at = null,
    payment_failure_reason = null
  where id = b.id;

  return jsonb_build_object(
    'reference', b.reference,
    'service_name', b.service_name,
    'price', b.price,
    'customer_name', b.customer_name,
    'customer_email', b.customer_email,
    'client_reference', v_client,
    'attempt', b.payment_attempts + 1
  );
end
$$;

drop function if exists public.record_booking_checkout(text, text);
drop function if exists public.record_booking_checkout(text, text, text);

create or replace function public.record_booking_checkout(
  p_client_reference text,
  p_checkout_id text,
  p_checkout_url text default null
)
returns boolean
language plpgsql security definer set search_path = pg_catalog, public
as $$
begin
  update public.bookings
  set
    payment_checkout_id = coalesce(nullif(trim(coalesce(p_checkout_id, '')), ''), payment_checkout_id),
    payment_checkout_url = coalesce(nullif(trim(coalesce(p_checkout_url, '')), ''), payment_checkout_url)
  where payment_client_reference = upper(trim(coalesce(p_client_reference, '')))
    and payment_status = 'pending';
  return found;
end
$$;

revoke all on function public.begin_booking_payment(text, text, numeric) from public, anon, authenticated;
revoke all on function public.record_booking_checkout(text, text, text) from public, anon, authenticated;

grant execute on function public.begin_booking_payment(text, text, numeric) to service_role;
grant execute on function public.record_booking_checkout(text, text, text) to service_role;
