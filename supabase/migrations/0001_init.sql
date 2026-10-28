-- Elara Spa: initial schema
-- Run this once in the Supabase SQL editor (or with `supabase db push`).

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Settings (single row)
-- ---------------------------------------------------------------------------
create table public.spa_settings (
  id smallint primary key default 1 check (id = 1),
  spa_name text not null default 'Elara Spa',
  tagline text not null default 'A sanctuary for rest and renewal',
  phone text not null default '',
  email text not null default '',
  address text not null default '',
  open_hour smallint not null default 9 check (open_hour between 0 and 23),
  close_hour smallint not null default 22 check (close_hour between 1 and 24),
  -- How many appointments can run in the same hour (treatment rooms).
  capacity smallint not null default 3 check (capacity between 1 and 50),
  max_days_ahead smallint not null default 60 check (max_days_ahead between 1 and 365),
  timezone text not null default 'Africa/Lagos',
  currency text not null default 'NGN',
  updated_at timestamptz not null default now(),
  check (close_hour > open_hour)
);

insert into public.spa_settings (id) values (1);

-- ---------------------------------------------------------------------------
-- Staff profiles (one per auth user that is allowed into the dashboard)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (length(trim(full_name)) > 0),
  email text not null default '',
  role text not null check (role in ('owner', 'receptionist')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create or replace function public.staff_role()
returns text
language sql stable security definer set search_path = public
as $$
  select role from public.profiles where id = auth.uid() and active
$$;

create or replace function public.is_staff()
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.staff_role() is not null
$$;

create or replace function public.is_owner()
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce(public.staff_role() = 'owner', false)
$$;

-- Never leave the spa without an active owner.
create or replace function public.guard_last_owner()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if (tg_op = 'DELETE' and old.role = 'owner' and old.active)
     or (tg_op = 'UPDATE' and old.role = 'owner' and old.active
         and (new.role <> 'owner' or not new.active)) then
    if not exists (
      select 1 from public.profiles
      where role = 'owner' and active and id <> old.id
    ) then
      raise exception 'LAST_OWNER';
    end if;
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end
$$;

create trigger profiles_guard_last_owner
  before update or delete on public.profiles
  for each row execute function public.guard_last_owner();

-- ---------------------------------------------------------------------------
-- Services
-- ---------------------------------------------------------------------------
create table public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  description text not null default '',
  price numeric(12, 2) not null check (price >= 0),
  active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

insert into public.services (name, description, price, sort_order) values
  ('Swedish Massage', 'Long, flowing strokes that ease tension and calm the mind.', 25000, 1),
  ('Deep Tissue Massage', 'Firm, focused pressure for knots and lingering muscle tension.', 30000, 2),
  ('Hot Stone Therapy', 'Warm basalt stones melt away stress and stiffness.', 35000, 3),
  ('Aromatherapy Massage', 'A gentle massage with essential oils chosen for your mood.', 28000, 4),
  ('Signature Facial', 'Cleanse, exfoliate and hydrate for a fresh, radiant glow.', 22000, 5),
  ('Body Scrub & Wrap', 'Polish and nourish the skin, finished with a soothing wrap.', 26000, 6);

-- ---------------------------------------------------------------------------
-- Bookings (every appointment is one hour)
-- ---------------------------------------------------------------------------
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  service_id uuid references public.services (id) on delete set null,
  service_name text not null,
  price numeric(12, 2) not null,
  customer_name text not null,
  customer_phone text not null,
  customer_email text,
  notes text,
  start_at timestamptz not null,
  end_at timestamptz not null,
  room smallint not null check (room >= 1),
  status text not null default 'confirmed'
    check (status in ('confirmed', 'completed', 'cancelled', 'no_show')),
  source text not null check (source in ('online', 'staff')),
  created_by uuid references public.profiles (id) on delete set null,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Two active bookings can never hold the same room in the same hour.
create unique index bookings_slot_room_uniq
  on public.bookings (start_at, room) where status <> 'cancelled';
create index bookings_start_idx on public.bookings (start_at);
create index bookings_phone_idx on public.bookings (customer_phone);

create or replace function public.bookings_before_update()
returns trigger
language plpgsql
as $$
begin
  if old.status = 'cancelled' and new.status <> 'cancelled' then
    raise exception 'BOOKING_CANCELLED';
  end if;
  if new.status = 'cancelled' and old.status <> 'cancelled' then
    new.cancelled_at := now();
  end if;
  new.updated_at := now();
  return new;
end
$$;

create trigger bookings_before_update
  before update on public.bookings
  for each row execute function public.bookings_before_update();

-- Short, unguessable booking reference, e.g. EL-7KQ2M9XA
create or replace function public.gen_booking_reference()
returns text
language plpgsql volatile set search_path = public, extensions
as $$
declare
  chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea := gen_random_bytes(8);
  ref text := '';
begin
  for i in 0..7 loop
    ref := ref || substr(chars, 1 + (get_byte(bytes, i) % 32), 1);
  end loop;
  return 'EL-' || ref;
end
$$;

-- Validates a slot and returns a free room, holding a lock on that hour until
-- the calling transaction ends. Raises SLOT_* errors when the slot is unusable.
create or replace function public.assign_room(p_start timestamptz, p_exclude uuid default null)
returns smallint
language plpgsql security definer set search_path = public
as $$
declare
  s public.spa_settings;
  local_ts timestamp;
  h int;
  taken int;
  room_no smallint;
begin
  select * into s from public.spa_settings where id = 1;

  if p_start is null then
    raise exception 'SLOT_INVALID';
  end if;
  local_ts := p_start at time zone s.timezone;
  if date_trunc('hour', local_ts) <> local_ts then
    raise exception 'SLOT_INVALID';
  end if;
  h := extract(hour from local_ts);
  if h < s.open_hour or h + 1 > s.close_hour then
    raise exception 'SLOT_OUTSIDE_HOURS';
  end if;
  if p_start <= now() then
    raise exception 'SLOT_IN_PAST';
  end if;
  if local_ts::date > (now() at time zone s.timezone)::date + s.max_days_ahead then
    raise exception 'SLOT_TOO_FAR';
  end if;

  -- Serialise everyone booking this exact hour.
  perform pg_advisory_xact_lock(extract(epoch from p_start)::bigint);

  select count(*) into taken
  from public.bookings b
  where b.start_at = p_start and b.status <> 'cancelled'
    and (p_exclude is null or b.id <> p_exclude);
  if taken >= s.capacity then
    raise exception 'SLOT_FULL';
  end if;

  select r into room_no
  from generate_series(1, s.capacity) as r
  where not exists (
    select 1 from public.bookings b
    where b.start_at = p_start and b.room = r and b.status <> 'cancelled'
      and (p_exclude is null or b.id <> p_exclude)
  )
  order by r
  limit 1;

  if room_no is null then
    raise exception 'SLOT_FULL';
  end if;
  return room_no;
end
$$;

-- Public + staff booking entry point.
create or replace function public.create_booking(
  p_service_id uuid,
  p_start_at timestamptz,
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text default null,
  p_notes text default null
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
  v_room smallint;
  v_ref text;
  v_id uuid;
begin
  select * into svc from public.services where id = p_service_id and active;
  if not found then
    raise exception 'SERVICE_UNAVAILABLE';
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
    start_at, end_at, room, source, created_by
  ) values (
    v_ref, svc.id, svc.name, svc.price,
    v_name, v_phone, v_email, v_notes,
    p_start_at, p_start_at + interval '1 hour', v_room,
    case when v_staff then 'staff' else 'online' end,
    case when v_staff then auth.uid() end
  )
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'reference', v_ref);
end
$$;

create or replace function public.reschedule_booking(p_booking_id uuid, p_start_at timestamptz)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  b public.bookings;
  v_room smallint;
begin
  if not public.is_staff() then
    raise exception 'NOT_ALLOWED';
  end if;

  select * into b from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'BOOKING_NOT_FOUND';
  end if;
  if b.status <> 'confirmed' then
    raise exception 'BOOKING_NOT_ACTIVE';
  end if;

  v_room := public.assign_room(p_start_at, p_booking_id);

  update public.bookings
  set start_at = p_start_at, end_at = p_start_at + interval '1 hour', room = v_room
  where id = p_booking_id;
end
$$;

-- Bookable slots for one local date. Only future slots are returned.
create or replace function public.get_availability(p_date date)
returns table (slot_start timestamptz, remaining int)
language sql stable security definer set search_path = public
as $$
  with s as (select * from public.spa_settings where id = 1),
  slots as (
    select ((p_date + make_interval(hours => h)) at time zone s.timezone) as slot_start,
           s.capacity
    from s, generate_series(s.open_hour, s.close_hour - 1) as h
    where p_date <= (now() at time zone s.timezone)::date + s.max_days_ahead
  )
  select sl.slot_start,
         greatest(sl.capacity - (
           select count(*) from public.bookings b
           where b.start_at = sl.slot_start and b.status <> 'cancelled'
         ), 0)::int as remaining
  from slots sl
  where sl.slot_start > now()
  order by sl.slot_start
$$;

-- What a customer may see about their own booking, by reference.
create or replace function public.get_public_booking(p_reference text)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'reference', reference,
    'service_name', service_name,
    'price', price,
    'customer_name', customer_name,
    'start_at', start_at,
    'status', status
  )
  from public.bookings
  where reference = upper(trim(p_reference))
$$;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.spa_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.services enable row level security;
alter table public.bookings enable row level security;

create policy "settings are public" on public.spa_settings
  for select using (true);
create policy "owner updates settings" on public.spa_settings
  for update using (public.is_owner()) with check (public.is_owner());

create policy "staff see profiles" on public.profiles
  for select using (id = auth.uid() or public.is_staff());
create policy "owner manages profiles" on public.profiles
  for all using (public.is_owner()) with check (public.is_owner());

create policy "active services are public" on public.services
  for select using (active or public.is_staff());
create policy "owner manages services" on public.services
  for all using (public.is_owner()) with check (public.is_owner());

create policy "staff see bookings" on public.bookings
  for select using (public.is_staff());
create policy "staff update bookings" on public.bookings
  for update using (public.is_staff()) with check (public.is_staff());

-- Explicit table access for the API roles (RLS above decides which rows).
grant select on public.spa_settings, public.services to anon, authenticated;
grant update on public.spa_settings to authenticated;
grant insert, update, delete on public.services to authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select on public.bookings to authenticated;

-- Bookings are only created / moved through the functions above, so staff can
-- change status and contact details directly but never the slot or room.
revoke insert, update, delete on public.bookings from anon, authenticated;
grant update (status, customer_name, customer_phone, customer_email, notes)
  on public.bookings to authenticated;

revoke execute on function public.assign_room(timestamptz, uuid) from public, anon, authenticated;
revoke execute on function public.gen_booking_reference() from public, anon, authenticated;
revoke execute on function public.reschedule_booking(uuid, timestamptz) from public, anon;
grant execute on function public.create_booking(uuid, timestamptz, text, text, text, text) to anon, authenticated;
grant execute on function public.get_availability(date) to anon, authenticated;
grant execute on function public.get_public_booking(text) to anon, authenticated;
grant execute on function public.reschedule_booking(uuid, timestamptz) to authenticated;
