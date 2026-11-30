-- Elara Spa: full payment at online booking through Hubtel hosted checkout.
-- Run in the Supabase SQL editor after 0013_phone_limit_digits.sql, BEFORE the
-- payment code goes live. Safe to run twice.
--
-- A separate payment track keeps bookings.status unchanged. `payment_required`
-- is true only for newly created online bookings, so existing and staff
-- bookings keep their "pay at the spa" promise.

alter table public.bookings
  add column if not exists payment_required boolean not null default false,
  add column if not exists payment_status text not null default 'none',
  add column if not exists payment_client_reference text,
  add column if not exists payment_checkout_id text,
  add column if not exists payment_transaction_id text,
  add column if not exists payment_order_id text,
  add column if not exists payment_attempts smallint not null default 0,
  add column if not exists payment_amount numeric(12, 2),
  add column if not exists payment_initiated_at timestamptz,
  add column if not exists payment_paid_at timestamptz,
  add column if not exists payment_failed_at timestamptz,
  add column if not exists payment_failure_reason text;

alter table public.bookings drop constraint if exists bookings_payment_status_check;
alter table public.bookings add constraint bookings_payment_status_check
  check (payment_status in ('none', 'pending', 'paid', 'failed', 'expired', 'refunded', 'anomaly'));

create unique index if not exists bookings_payment_client_reference_uniq
  on public.bookings (payment_client_reference) where payment_client_reference is not null;
create index if not exists bookings_payment_pending_idx
  on public.bookings (payment_status, payment_initiated_at)
  where payment_status = 'pending';

-- Same signature as 0013: only the inserted payment_required value is new.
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
  v_phone_key text := right(regexp_replace(v_phone, '\D', '', 'g'), 9);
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
    where right(phone_digits, 9) = v_phone_key and status = 'confirmed' and start_at > now()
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
    terms_version, terms_accepted_at, payment_required
  ) values (
    v_ref, svc.id, svc.name, svc.price,
    v_name, v_phone, v_email, v_notes,
    p_start_at, p_start_at + interval '1 hour', v_room,
    case when v_staff then 'staff' else 'online' end,
    case when v_staff then auth.uid() end,
    v_terms, case when v_terms is not null then now() end,
    not v_staff
  )
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'reference', v_ref);
end
$$;

-- The guest's booking page needs the payment state, but not transaction ids.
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
    'payment_required', b.payment_required,
    'payment_status', b.payment_status,
    'payment_client_reference', b.payment_client_reference,
    'payment_amount', b.payment_amount,
    'payment_initiated_at', b.payment_initiated_at,
    'has_feedback', exists (select 1 from public.feedback f where f.booking_id = b.id)
  )
  from public.bookings b
  where b.reference = upper(trim(p_reference))
$$;

-- Start (or retry) a checkout. Only the service-role client may call this.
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
  if b.payment_status not in ('none', 'failed', 'expired') then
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

-- Store Hubtel's checkout id once the hosted page has been created.
create or replace function public.record_booking_checkout(
  p_client_reference text,
  p_checkout_id text
)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  update public.bookings
  set payment_checkout_id = nullif(trim(coalesce(p_checkout_id, '')), '')
  where payment_client_reference = upper(trim(coalesce(p_client_reference, '')))
    and payment_status = 'pending';
end
$$;

-- Settle a callback or a status check. Terminal states are immutable, and a
-- success for a released slot or a wrong amount is kept for owner review.
create or replace function public.settle_booking_payment(
  p_client_reference text,
  p_result text,
  p_transaction_id text default null,
  p_order_id text default null,
  p_checkout_id text default null,
  p_amount numeric default null
)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  b public.bookings;
  v_client text := upper(trim(coalesce(p_client_reference, '')));
  v_result text := lower(trim(coalesce(p_result, '')));
  v_outcome text;
begin
  select * into b from public.bookings
  where payment_client_reference = v_client for update;

  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  -- An anomaly is for the owner to resolve; a later callback must not settle it silently.
  if b.payment_status in ('paid', 'refunded', 'anomaly') then
    return jsonb_build_object('outcome', 'duplicate', 'reference', b.reference);
  end if;
  if b.payment_status not in ('pending', 'failed', 'expired') then
    return jsonb_build_object('outcome', 'ignored', 'reference', b.reference);
  end if;

  if v_result = 'paid' then
    if b.status <> 'confirmed' or p_amount is null or p_amount <> b.payment_amount then
      update public.bookings set
        payment_status = 'anomaly',
        payment_transaction_id = coalesce(p_transaction_id, payment_transaction_id),
        payment_order_id = coalesce(p_order_id, payment_order_id),
        payment_failure_reason = 'SUCCESS_AFTER_EXPIRY_OR_AMOUNT_MISMATCH'
      where id = b.id;
      v_outcome := 'anomaly';
    else
      update public.bookings set
        payment_status = 'paid',
        payment_paid_at = now(),
        payment_transaction_id = p_transaction_id,
        payment_order_id = p_order_id,
        payment_checkout_id = coalesce(p_checkout_id, payment_checkout_id),
        payment_failure_reason = null
      where id = b.id;
      v_outcome := 'paid';
    end if;
  elsif v_result = 'failed' then
    update public.bookings set
      payment_status = 'failed',
      payment_failed_at = now(),
      payment_failure_reason = 'HUBTEL_FAILED',
      payment_transaction_id = coalesce(p_transaction_id, payment_transaction_id)
    where id = b.id;
    v_outcome := 'failed';
  elsif v_result = 'anomaly' then
    update public.bookings set
      payment_status = 'anomaly',
      payment_failure_reason = 'SUCCESS_AFTER_EXPIRY_OR_AMOUNT_MISMATCH',
      payment_transaction_id = coalesce(p_transaction_id, payment_transaction_id),
      payment_order_id = coalesce(p_order_id, payment_order_id),
      payment_checkout_id = coalesce(p_checkout_id, payment_checkout_id)
    where id = b.id;
    v_outcome := 'anomaly';
  else
    return jsonb_build_object('outcome', 'ignored', 'reference', b.reference);
  end if;

  return jsonb_build_object(
    'outcome', v_outcome,
    'reference', b.reference,
    'service_name', b.service_name,
    'price', b.price,
    'customer_name', b.customer_name,
    'customer_email', b.customer_email,
    'start_at', b.start_at
  );
end
$$;

-- Release slots held by abandoned checkouts. Called before availability reads
-- and by the daily sweep; no sub-daily cron is needed.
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
  where payment_status = 'pending'
    and status = 'confirmed'
    and payment_initiated_at < now() - interval '15 minutes';
  get diagnostics v_count = row_count;
  return v_count;
end
$$;

revoke all on function public.begin_booking_payment(text, text, numeric) from public, anon, authenticated;
revoke all on function public.record_booking_checkout(text, text) from public, anon, authenticated;
revoke all on function public.settle_booking_payment(text, text, text, text, text, numeric) from public, anon, authenticated;
revoke all on function public.expire_unpaid_bookings() from public, anon, authenticated;

grant execute on function public.begin_booking_payment(text, text, numeric) to service_role;
grant execute on function public.record_booking_checkout(text, text) to service_role;
grant execute on function public.settle_booking_payment(text, text, text, text, text, numeric) to service_role;
grant execute on function public.expire_unpaid_bookings() to service_role;
