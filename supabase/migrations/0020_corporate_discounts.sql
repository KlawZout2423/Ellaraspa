-- 0020_corporate_discounts.sql
--
-- Database-authoritative corporate discounts (Approach A):
-- 1. `corporate_offers` table (owner-only management, deactivated rather than deleted).
-- 2. Snapshot columns on `bookings` (`original_price`, `discount_amount`,
--    `corporate_offer_id`, `corporate_code`, `corporate_company`). `bookings.price`
--    stores the final net amount so Hubtel checkout, callbacks, refunds and reports
--    continue to use `price` as the amount charged.
-- 3. `resolve_corporate_discount` internal helper shared by both
--    `preview_corporate_discount` and `create_booking` (under `FOR UPDATE` row lock).
-- 4. `get_public_booking` returns the discount snapshot alongside the booking.
--
-- Apply in the Supabase SQL editor after 0019_checkout_recovery.sql.
-- Safe to run more than once.

create table if not exists public.corporate_offers (
  id uuid primary key default gen_random_uuid(),
  company_name text not null check (length(trim(company_name)) between 2 and 100),
  code text not null check (code ~ '^[A-Z0-9_-]{2,32}$'),
  discount_type text not null check (discount_type in ('percent', 'fixed')),
  discount_value numeric(12, 2) not null check (
    discount_value > 0 and (discount_type <> 'percent' or discount_value < 100)
  ),
  max_redemptions integer check (max_redemptions is null or max_redemptions > 0),
  expires_at timestamptz,
  active boolean not null default true,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists corporate_offers_code_uniq
  on public.corporate_offers (upper(code));

alter table public.corporate_offers enable row level security;

revoke all on table public.corporate_offers from public, anon;
grant select, insert, update on table public.corporate_offers to authenticated;

drop policy if exists corporate_offers_owner_select on public.corporate_offers;
create policy corporate_offers_owner_select on public.corporate_offers
  for select using (public.is_owner());

drop policy if exists corporate_offers_owner_insert on public.corporate_offers;
create policy corporate_offers_owner_insert on public.corporate_offers
  for insert with check (public.is_owner());

drop policy if exists corporate_offers_owner_update on public.corporate_offers;
create policy corporate_offers_owner_update on public.corporate_offers
  for update using (public.is_owner()) with check (public.is_owner());

alter table public.bookings
  add column if not exists original_price numeric(12, 2),
  add column if not exists discount_amount numeric(12, 2) not null default 0,
  add column if not exists corporate_offer_id uuid references public.corporate_offers(id) on delete set null,
  add column if not exists corporate_code text,
  add column if not exists corporate_company text;

create index if not exists bookings_corporate_offer_idx
  on public.bookings (corporate_offer_id, status)
  where corporate_offer_id is not null;

-- Single source of truth for corporate discount validation and rounding.
create or replace function public.resolve_corporate_discount(
  p_base_price numeric,
  p_code text,
  p_phone_key text default null,
  p_lock boolean default false
)
returns table (
  offer_id uuid,
  code text,
  company_name text,
  discount_type text,
  discount_value numeric,
  discount_amount numeric,
  final_price numeric
)
language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  offer public.corporate_offers;
  v_code text := upper(trim(coalesce(p_code, '')));
  v_phone text := nullif(trim(coalesce(p_phone_key, '')), '');
  v_discount numeric(12, 2);
  v_final numeric(12, 2);
  v_used integer;
begin
  if v_code = '' then
    raise exception 'DISCOUNT_CODE_REQUIRED';
  end if;

  if p_base_price is null or p_base_price <= 0 then
    raise exception 'SERVICE_UNAVAILABLE';
  end if;

  if p_lock then
    select * into offer from public.corporate_offers
    where upper(public.corporate_offers.code) = v_code
    for update;
  else
    select * into offer from public.corporate_offers
    where upper(public.corporate_offers.code) = v_code;
  end if;

  if not found or not offer.active then
    raise exception 'DISCOUNT_INVALID';
  end if;

  if offer.expires_at is not null and offer.expires_at <= now() then
    raise exception 'DISCOUNT_EXPIRED';
  end if;

  -- Active reservations count against limits; cancelled, expired, and >15m abandoned unpaid holds do not.
  if offer.max_redemptions is not null then
    select count(*) into v_used
    from public.bookings b
    where b.corporate_offer_id = offer.id
      and b.status <> 'cancelled'
      and b.payment_status <> 'expired'
      and not (
        b.payment_required
        and b.source = 'online'
        and b.payment_paid_at is null
        and coalesce(b.payment_initiated_at, b.created_at) < now() - interval '15 minutes'
      );
    if v_used >= offer.max_redemptions then
      raise exception 'DISCOUNT_LIMIT_REACHED';
    end if;
  end if;

  if v_phone is not null and exists (
    select 1 from public.bookings b
    where b.corporate_offer_id = offer.id
      and b.status <> 'cancelled'
      and b.payment_status <> 'expired'
      and not (
        b.payment_required
        and b.source = 'online'
        and b.payment_paid_at is null
        and coalesce(b.payment_initiated_at, b.created_at) < now() - interval '15 minutes'
      )
      and right(b.phone_digits, 9) = v_phone
  ) then
    raise exception 'DISCOUNT_ALREADY_USED';
  end if;

  if offer.discount_type = 'percent' then
    v_discount := round(p_base_price * (offer.discount_value / 100.0), 2);
  else
    v_discount := round(offer.discount_value, 2);
  end if;

  v_final := round(p_base_price - v_discount, 2);

  if v_discount <= 0 or v_final <= 0 then
    raise exception 'DISCOUNT_ZERO_OR_NEGATIVE';
  end if;

  return query select
    offer.id,
    offer.code,
    offer.company_name,
    offer.discount_type,
    offer.discount_value,
    v_discount,
    v_final;
end
$$;

revoke all on function public.resolve_corporate_discount(numeric, text, text, boolean) from public, anon, authenticated;

-- Public server-side preview for the booking Details step.
create or replace function public.preview_corporate_discount(
  p_service_id uuid,
  p_code text,
  p_customer_phone text default null
)
returns jsonb
language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  svc public.services;
  v_digits text := regexp_replace(coalesce(p_customer_phone, ''), '\D', '', 'g');
  v_phone_key text := case when length(v_digits) >= 7 then right(v_digits, 9) else null end;
  d record;
begin
  select * into svc from public.services where id = p_service_id and active;
  if not found or svc.price <= 0 then
    raise exception 'SERVICE_UNAVAILABLE';
  end if;

  select * into d from public.resolve_corporate_discount(svc.price, p_code, v_phone_key, false);

  return jsonb_build_object(
    'offer_id', d.offer_id,
    'code', d.code,
    'company_name', d.company_name,
    'discount_type', d.discount_type,
    'discount_value', d.discount_value,
    'original_price', svc.price,
    'discount_amount', d.discount_amount,
    'final_price', d.final_price
  );
end
$$;

grant execute on function public.preview_corporate_discount(uuid, text, text) to anon, authenticated;

-- Drop the 7-argument overload from 0014 so PostgREST resolves cleanly.
drop function if exists public.create_booking(uuid, timestamptz, text, text, text, text, text);

create or replace function public.create_booking(
  p_service_id uuid,
  p_start_at timestamptz,
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text default null,
  p_notes text default null,
  p_terms_version text default null,
  p_corporate_code text default null
)
returns jsonb
language plpgsql security definer set search_path = pg_catalog, public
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
  v_code text := nullif(upper(trim(coalesce(p_corporate_code, ''))), '');
  v_room smallint;
  v_ref text;
  v_id uuid;
  v_price numeric(12, 2);
  v_original numeric(12, 2);
  v_discount numeric(12, 2) := 0;
  v_offer_id uuid := null;
  v_offer_code text := null;
  v_offer_company text := null;
  d record;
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

  v_original := svc.price;
  v_price := svc.price;

  if v_code is not null then
    select * into d from public.resolve_corporate_discount(svc.price, v_code, v_phone_key, true);
    v_offer_id := d.offer_id;
    v_offer_code := d.code;
    v_offer_company := d.company_name;
    v_discount := d.discount_amount;
    v_price := d.final_price;
  end if;

  v_room := public.assign_room(p_start_at);

  loop
    v_ref := public.gen_booking_reference();
    exit when not exists (select 1 from public.bookings where reference = v_ref);
  end loop;

  insert into public.bookings (
    reference, service_id, service_name, price,
    original_price, discount_amount, corporate_offer_id, corporate_code, corporate_company,
    customer_name, customer_phone, customer_email, notes,
    start_at, end_at, room, source, created_by,
    terms_version, terms_accepted_at, payment_required
  ) values (
    v_ref, svc.id, svc.name, v_price,
    v_original, v_discount, v_offer_id, v_offer_code, v_offer_company,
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

grant execute on function public.create_booking(uuid, timestamptz, text, text, text, text, text, text) to anon, authenticated;

create or replace function public.get_public_booking(p_reference text)
returns jsonb
language sql stable security definer set search_path = pg_catalog, public
as $$
  select jsonb_build_object(
    'reference', b.reference,
    'service_name', b.service_name,
    'price', b.price,
    'original_price', b.original_price,
    'discount_amount', b.discount_amount,
    'corporate_code', b.corporate_code,
    'corporate_company', b.corporate_company,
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
