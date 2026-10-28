-- 0004_arrival_checkin_status.sql
-- Separate 3 events in Elara Spa booking lifecycle:
-- 1. Booking received (customer reserves slot)
-- 2. Appointment confirmed (automatic instant confirmation in V1)
-- 3. Customer arrived (receptionist checks guest in upon physical arrival)

alter table public.bookings drop constraint if exists bookings_status_check;

alter table public.bookings add constraint bookings_status_check
  check (status in ('confirmed', 'arrived', 'completed', 'cancelled', 'no_show'));

alter table public.bookings add column if not exists checked_in_at timestamptz;

comment on column public.bookings.checked_in_at is
  'Timestamp when the receptionist checked the customer in at the front desk.';

