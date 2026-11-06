-- Elara Spa: a therapist on every session, and monthly bonus targets for the owner.
-- Run in the Supabase SQL editor after 0009_packages_location.sql, BEFORE the new dashboard
-- goes live. Safe to run twice.

-- ---------------------------------------------------------------------------
-- Therapists. They don't sign in: reception chooses who does each session.
-- ---------------------------------------------------------------------------
create table if not exists public.therapists (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(trim(full_name)) between 2 and 100),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

-- Two "Ama"s would look the same in the picker. Capitals and extra spaces don't count,
-- so "Ama K." and "ama  k." are one person (and one set of bonus counts).
create unique index if not exists therapists_name_uniq
  on public.therapists (lower(regexp_replace(trim(full_name), '\s+', ' ', 'g')));

alter table public.therapists enable row level security;

drop policy if exists "staff see therapists" on public.therapists;
create policy "staff see therapists" on public.therapists
  for select using (public.is_staff());

drop policy if exists "owner updates therapists" on public.therapists;
create policy "owner updates therapists" on public.therapists
  for update using (public.is_owner()) with check (public.is_owner());

-- New therapists only arrive through add_therapist(), and nobody removes one, so old
-- sessions and reports always keep their name. Switching someone off hides them instead.
revoke all on public.therapists from anon, authenticated;
grant select on public.therapists to authenticated;
grant update (full_name, active, sort_order) on public.therapists to authenticated;

-- ---------------------------------------------------------------------------
-- Who did each session, and who at the desk chose them.
-- ---------------------------------------------------------------------------
alter table public.bookings
  add column if not exists therapist_id uuid references public.therapists (id) on delete restrict,
  add column if not exists therapist_set_by uuid references public.profiles (id) on delete set null,
  add column if not exists therapist_set_at timestamptz;

-- A therapist can't be with two guests in the same hour. A no-show frees the therapist
-- (but not the bed) for a walk-in.
create unique index if not exists bookings_therapist_hour_uniq
  on public.bookings (therapist_id, start_at)
  where therapist_id is not null and status not in ('cancelled', 'no_show');

-- ---------------------------------------------------------------------------
-- Status rules: no session starts or finishes without a therapist, and only the
-- owner reopens a finished one (so bonus counts can't be quietly changed).
-- ---------------------------------------------------------------------------
create or replace function public.bookings_therapist_rules()
returns trigger
language plpgsql set search_path = public
as $$
begin
  if new.status is distinct from old.status then
    if new.status in ('arrived', 'completed') and new.therapist_id is null then
      raise exception 'THERAPIST_REQUIRED';
    end if;
    -- Edits made in the SQL editor have no signed-in user and are left alone.
    if auth.uid() is not null and not public.is_owner() then
      if old.status = 'completed' then
        raise exception 'SESSION_LOCKED';
      end if;
      -- Reception may cancel a no-show (to free the bed) but never revive or complete it.
      if old.status = 'no_show' and new.status <> 'cancelled' then
        raise exception 'SESSION_LOCKED';
      end if;
    end if;
  end if;
  return new;
end
$$;

drop trigger if exists bookings_therapist_rules on public.bookings;
create trigger bookings_therapist_rules
  before update of status on public.bookings
  for each row execute function public.bookings_therapist_rules();

-- ---------------------------------------------------------------------------
-- Adding a therapist. Reception can do it while choosing one, so they're never stuck
-- when someone new starts. A name that's already there (any capitals) is reused.
-- ---------------------------------------------------------------------------
create or replace function public.add_therapist(p_full_name text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_name text := regexp_replace(trim(coalesce(p_full_name, '')), '\s+', ' ', 'g');
  t public.therapists;
begin
  if not public.is_staff() then
    raise exception 'NOT_ALLOWED';
  end if;
  if length(v_name) < 2 or length(v_name) > 100 then
    raise exception 'THERAPIST_NAME_INVALID';
  end if;

  select * into t from public.therapists where lower(regexp_replace(trim(full_name), '\s+', ' ', 'g')) = lower(v_name);
  if found then
    if not t.active then
      raise exception 'THERAPIST_SWITCHED_OFF';
    end if;
    return jsonb_build_object('id', t.id, 'created', false);
  end if;

  insert into public.therapists (full_name, created_by)
  values (v_name, auth.uid())
  returning * into t;
  return jsonb_build_object('id', t.id, 'created', true);
exception
  when unique_violation then
    -- Someone added the same name a moment ago: use theirs.
    select * into t from public.therapists where lower(regexp_replace(trim(full_name), '\s+', ' ', 'g')) = lower(v_name);
    return jsonb_build_object('id', t.id, 'created', false);
end
$$;

-- ---------------------------------------------------------------------------
-- Choosing the therapist for a booking. Pass null to clear it.
-- ---------------------------------------------------------------------------
create or replace function public.assign_therapist(p_booking_id uuid, p_therapist_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  b public.bookings;
begin
  if not public.is_staff() then
    raise exception 'NOT_ALLOWED';
  end if;

  select * into b from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'BOOKING_NOT_FOUND';
  end if;
  if b.status = 'cancelled' then
    raise exception 'BOOKING_CANCELLED';
  end if;
  if b.status in ('completed', 'no_show') and not public.is_owner() then
    raise exception 'THERAPIST_LOCKED';
  end if;
  if p_therapist_id is null and b.status in ('arrived', 'completed') then
    raise exception 'THERAPIST_REQUIRED';
  end if;
  -- Re-saving the therapist already on the booking is fine even if they've been switched off.
  if p_therapist_id is not null
     and p_therapist_id is distinct from b.therapist_id
     and not exists (select 1 from public.therapists t where t.id = p_therapist_id and t.active) then
    raise exception 'THERAPIST_INACTIVE';
  end if;

  update public.bookings
  set therapist_id = p_therapist_id,
      therapist_set_by = case when p_therapist_id is null then null else auth.uid() end,
      therapist_set_at = case when p_therapist_id is null then null else now() end
  where id = p_booking_id;
exception
  when unique_violation then
    raise exception 'THERAPIST_BUSY';
end
$$;

-- ---------------------------------------------------------------------------
-- Check-in: choose the therapist and mark the guest arrived in one step.
-- ---------------------------------------------------------------------------
create or replace function public.check_in_booking(p_booking_id uuid, p_therapist_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_status text;
begin
  if not public.is_staff() then
    raise exception 'NOT_ALLOWED';
  end if;

  select status into v_status from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'BOOKING_NOT_FOUND';
  end if;
  if v_status <> 'confirmed' then
    raise exception 'CHECKIN_NOT_ALLOWED';
  end if;
  if p_therapist_id is null then
    raise exception 'THERAPIST_REQUIRED';
  end if;

  perform public.assign_therapist(p_booking_id, p_therapist_id);

  update public.bookings
  set status = 'arrived', checked_in_at = now()
  where id = p_booking_id;
end
$$;

-- ---------------------------------------------------------------------------
-- Moving a booking keeps its therapist, unless they already have a guest at the new
-- time. Returns true when the therapist had to be cleared, so reception can choose again.
-- The return type changes, so the old function must go first.
-- ---------------------------------------------------------------------------
drop function if exists public.reschedule_booking(uuid, timestamptz);

create or replace function public.reschedule_booking(p_booking_id uuid, p_start_at timestamptz)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  b public.bookings;
  v_room smallint;
  v_clear boolean := false;
  v_constraint text;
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

  if b.therapist_id is not null then
    v_clear := exists (
      select 1 from public.bookings o
      where o.id <> p_booking_id
        and o.therapist_id = b.therapist_id
        and o.start_at = p_start_at
        and o.status not in ('cancelled', 'no_show')
    );
  end if;

  update public.bookings
  set start_at = p_start_at,
      end_at = p_start_at + interval '1 hour',
      room = v_room,
      therapist_id = case when v_clear then null else therapist_id end,
      therapist_set_by = case when v_clear then null else therapist_set_by end,
      therapist_set_at = case when v_clear then null else therapist_set_at end
  where id = p_booking_id;

  return v_clear;
exception
  when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    if v_constraint = 'bookings_therapist_hour_uniq' then
      raise exception 'THERAPIST_BUSY';
    end if;
    raise exception 'SLOT_FULL';
end
$$;

-- ---------------------------------------------------------------------------
-- Monthly bonus targets. The owner's alone: spa_settings is public, so not there.
-- Empty means no target.
-- ---------------------------------------------------------------------------
create table if not exists public.bonus_targets (
  id smallint primary key default 1 check (id = 1),
  sessions_per_month smallint check (sessions_per_month > 0),
  days_per_month smallint check (days_per_month between 1 and 31),
  updated_at timestamptz not null default now()
);

insert into public.bonus_targets (id) values (1) on conflict do nothing;

alter table public.bonus_targets enable row level security;

drop policy if exists "owner sees bonus targets" on public.bonus_targets;
create policy "owner sees bonus targets" on public.bonus_targets
  for select using (public.is_owner());

drop policy if exists "owner updates bonus targets" on public.bonus_targets;
create policy "owner updates bonus targets" on public.bonus_targets
  for update using (public.is_owner()) with check (public.is_owner());

revoke all on public.bonus_targets from anon, authenticated;
grant select, update on public.bonus_targets to authenticated;

-- ---------------------------------------------------------------------------
-- Signed-in staff only. The functions check is_staff() themselves as well.
-- ---------------------------------------------------------------------------
revoke execute on function public.add_therapist(text) from public, anon;
revoke execute on function public.assign_therapist(uuid, uuid) from public, anon;
revoke execute on function public.check_in_booking(uuid, uuid) from public, anon;
revoke execute on function public.reschedule_booking(uuid, timestamptz) from public, anon;
grant execute on function public.add_therapist(text) to authenticated;
grant execute on function public.assign_therapist(uuid, uuid) to authenticated;
grant execute on function public.check_in_booking(uuid, uuid) to authenticated;
grant execute on function public.reschedule_booking(uuid, timestamptz) to authenticated;
