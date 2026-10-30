-- Elara Spa: two guests at a time, guest cancel/change requests, WhatsApp follow-ups and social links.
-- Run in the Supabase SQL editor after 0006_ho_mirage_address.sql. Safe to run twice.

-- ---------------------------------------------------------------------------
-- One room with two beds, so two guests can be booked for the same hour.
-- ---------------------------------------------------------------------------
alter table public.spa_settings alter column capacity set default 2;
update public.spa_settings set capacity = 2, updated_at = now() where id = 1 and capacity = 1;

-- ---------------------------------------------------------------------------
-- Social pages, added by the owner in Settings when they are ready.
-- ---------------------------------------------------------------------------
alter table public.spa_settings
  add column if not exists instagram text not null default '',
  add column if not exists tiktok text not null default '';

-- ---------------------------------------------------------------------------
-- Who at the spa has followed up on a booking.
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'bookings' and column_name = 'acknowledged_at'
  ) then
    alter table public.bookings add column acknowledged_at timestamptz;
    -- Bookings made before this feature shouldn't all show up as new.
    update public.bookings set acknowledged_at = created_at;
  end if;
end
$$;

alter table public.bookings add column if not exists reminded_at timestamptz;

grant update (acknowledged_at, reminded_at) on public.bookings to authenticated;

-- ---------------------------------------------------------------------------
-- Guest requests. A request never changes the booking itself: staff decide.
-- ---------------------------------------------------------------------------
create table if not exists public.booking_requests (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  kind text not null check (kind in ('cancel', 'change')),
  message text check (length(message) <= 500),
  status text not null default 'open' check (status in ('open', 'done', 'declined')),
  handled_by uuid references public.profiles (id) on delete set null,
  handled_at timestamptz,
  created_at timestamptz not null default now()
);

-- One open request per booking, so the form can't be used to flood the dashboard.
create unique index if not exists booking_requests_one_open
  on public.booking_requests (booking_id) where status = 'open';

alter table public.booking_requests enable row level security;

drop policy if exists "staff see requests" on public.booking_requests;
create policy "staff see requests" on public.booking_requests
  for select using (public.is_staff());
drop policy if exists "staff update requests" on public.booking_requests;
create policy "staff update requests" on public.booking_requests
  for update using (public.is_staff()) with check (public.is_staff());

grant select on public.booking_requests to authenticated;
grant update (status, handled_by, handled_at) on public.booking_requests to authenticated;

create or replace function public.request_booking_change(p_reference text, p_kind text, p_message text default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  b public.bookings;
  v_message text := nullif(trim(coalesce(p_message, '')), '');
begin
  if p_kind is null or p_kind not in ('cancel', 'change') or length(coalesce(v_message, '')) > 500 then
    raise exception 'REQUEST_INVALID';
  end if;

  select * into b from public.bookings where reference = upper(trim(p_reference));
  if not found or b.status <> 'confirmed' or b.start_at <= now() then
    raise exception 'REQUEST_NOT_OPEN';
  end if;

  insert into public.booking_requests (booking_id, kind, message)
  values (b.id, p_kind, v_message);
exception
  when unique_violation then
    raise exception 'REQUEST_EXISTS';
end
$$;

-- The open request on a booking, if any, for the guest's own booking page.
create or replace function public.get_open_request(p_reference text)
returns text
language sql stable security definer set search_path = public
as $$
  select r.kind
  from public.booking_requests r
  join public.bookings b on b.id = r.booking_id
  where b.reference = upper(trim(p_reference)) and r.status = 'open'
$$;

-- Once a booking has been cancelled or moved, its request has been dealt with.
create or replace function public.close_requests_on_booking_change()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  update public.booking_requests
  set status = 'done', handled_by = auth.uid(), handled_at = now()
  where booking_id = new.id and status = 'open';
  return new;
end
$$;

drop trigger if exists bookings_close_requests on public.bookings;
create trigger bookings_close_requests
  after update of status, start_at on public.bookings
  for each row
  when (
    (new.status = 'cancelled' and old.status <> 'cancelled')
    or new.start_at <> old.start_at
  )
  execute function public.close_requests_on_booking_change();

revoke execute on function public.close_requests_on_booking_change() from public, anon, authenticated;
grant execute on function public.request_booking_change(text, text, text) to anon, authenticated;
grant execute on function public.get_open_request(text) to anon, authenticated;
