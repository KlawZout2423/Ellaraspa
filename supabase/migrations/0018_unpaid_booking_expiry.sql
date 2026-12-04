-- 0018_unpaid_booking_expiry.sql
--
-- Closes the gap left by 0014: only `pending` checkouts used to expire. An online
-- booking that was created but never reached Hubtel (`none`), or whose checkout
-- failed (`failed`), held its slot forever.
--
-- Policy stays at 15 minutes. `payment_initiated_at` is preferred (a retry resets
-- it); `created_at` covers rows that never started a payment.
--
-- `expired` is terminal here: expiry also sets `status = 'cancelled'`, so
-- begin_booking_payment no longer accepts it for a retry. Guests are told to book
-- again, which matches the guest copy and frees the slot.
--
-- Apply by hand in the Supabase SQL editor before deploying the matching code.
-- Safe to run more than once.

create or replace function public.begin_booking_payment(
  p_reference text,
  p_client_reference text,
  p_amount numeric
)
returns jsonb
language plpgsql security definer set search_path = public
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
  -- `expired` is cancelled by the sweep below, so it is not retryable.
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

create or replace function public.expire_unpaid_bookings()
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_count integer;
begin
  update public.bookings set
    payment_status = 'expired',
    payment_failed_at = now(),
    payment_failure_reason = 'PAYMENT_WINDOW_EXPIRED',
    status = 'cancelled'
  where payment_required
    and source = 'online'
    and status = 'confirmed'
    and payment_status in ('none', 'pending', 'failed')
    and payment_paid_at is null
    and coalesce(payment_initiated_at, created_at) < now() - interval '15 minutes';
  get diagnostics v_count = row_count;
  return v_count;
end
$$;

revoke all on function public.begin_booking_payment(text, text, numeric) from public, anon, authenticated;
revoke all on function public.expire_unpaid_bookings() from public, anon, authenticated;

grant execute on function public.begin_booking_payment(text, text, numeric) to service_role;
grant execute on function public.expire_unpaid_bookings() to service_role;
