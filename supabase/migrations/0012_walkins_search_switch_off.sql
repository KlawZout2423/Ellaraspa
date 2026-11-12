-- Elara Spa: walk-ins in the current hour, phone search that ignores spaces, the sample
-- treatments switched off for good, therapists freed from upcoming sessions when switched
-- off, and a safer last-owner check.
-- Run in the Supabase SQL editor after 0011_treatment_expect.sql, BEFORE the new code goes
-- live (the Bookings search reads phone_digits). Safe to run twice.

-- ---------------------------------------------------------------------------
-- Walk-ins. Guests book an hour before it starts; staff can still fit a walk-in into an
-- hour until it ends. Rescheduling uses the same rule.
-- ---------------------------------------------------------------------------
create or replace function public.assign_room(p_start timestamptz, p_exclude uuid default null)
returns smallint
language plpgsql security definer set search_path = public
as $$
declare
  s public.spa_settings;
  v_staff boolean := public.is_staff();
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
  if (v_staff and p_start + interval '1 hour' <= now())
     or (not v_staff and p_start <= now()) then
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

-- Bookable slots for one local date, by the same rule as assign_room.
create or replace function public.get_availability(p_date date)
returns table (slot_start timestamptz, remaining int)
language sql stable security definer set search_path = public
as $$
  with s as (select *, public.is_staff() as staff from public.spa_settings where id = 1),
  slots as (
    select ((p_date + make_interval(hours => h)) at time zone s.timezone) as slot_start,
           s.capacity,
           s.staff
    from s, generate_series(s.open_hour, s.close_hour - 1) as h
    where p_date <= (now() at time zone s.timezone)::date + s.max_days_ahead
  )
  select sl.slot_start,
         greatest(sl.capacity - (
           select count(*) from public.bookings b
           where b.start_at = sl.slot_start and b.status <> 'cancelled'
         ), 0)::int as remaining
  from slots sl
  where case when sl.staff then sl.slot_start + interval '1 hour' else sl.slot_start end > now()
  order by sl.slot_start
$$;

-- ---------------------------------------------------------------------------
-- Phone search. Guests type numbers with spaces ("024 850 2367"), so search the digits.
-- ---------------------------------------------------------------------------
alter table public.bookings
  add column if not exists phone_digits text
  generated always as (regexp_replace(customer_phone, '\D', '', 'g')) stored;

-- ---------------------------------------------------------------------------
-- The six sample treatments from the first migration were switched back on, and the site
-- only hid them by name. Switch off the ones still at a sample price; a price the owner
-- changed means they want it, so that one stays as it is.
-- ---------------------------------------------------------------------------
update public.services s set active = false
from (values
  ('Swedish Massage', 25000), ('Swedish Massage', 500), ('Swedish Massage', 350),
  ('Deep Tissue Massage', 30000), ('Deep Tissue Massage', 600), ('Deep Tissue Massage', 420),
  ('Hot Stone Therapy', 35000), ('Hot Stone Therapy', 750), ('Hot Stone Therapy', 480),
  ('Aromatherapy Massage', 28000), ('Aromatherapy Massage', 550), ('Aromatherapy Massage', 380),
  ('Signature Facial', 22000), ('Signature Facial', 450), ('Signature Facial', 300),
  ('Body Scrub & Wrap', 26000), ('Body Scrub & Wrap', 550), ('Body Scrub & Wrap', 360)
) as v(name, price)
where s.name = v.name and s.price = v.price and s.active;

-- ---------------------------------------------------------------------------
-- Switching a therapist off frees their upcoming sessions, so reception chooses someone
-- else instead of checking a guest in with a therapist who has left. Sessions under way
-- or already over keep the name.
-- ---------------------------------------------------------------------------
create or replace function public.free_switched_off_therapist()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  update public.bookings
  set therapist_id = null, therapist_set_by = null, therapist_set_at = null
  where therapist_id = new.id and status = 'confirmed' and end_at > now();
  return new;
end
$$;

drop trigger if exists therapists_free_on_switch_off on public.therapists;
create trigger therapists_free_on_switch_off
  after update of active on public.therapists
  for each row
  when (old.active and not new.active)
  execute function public.free_switched_off_therapist();

revoke execute on function public.free_switched_off_therapist() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Last owner. Two owners deactivating each other at the same moment could each see the
-- other as still active. Taking turns closes that gap.
-- ---------------------------------------------------------------------------
create or replace function public.guard_last_owner()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if (tg_op = 'DELETE' and old.role = 'owner' and old.active)
     or (tg_op = 'UPDATE' and old.role = 'owner' and old.active
         and (new.role <> 'owner' or not new.active)) then
    -- Held until commit, so the next owner change waits and then sees this one.
    perform pg_advisory_xact_lock(hashtext('elara.last_owner'), 0);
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
