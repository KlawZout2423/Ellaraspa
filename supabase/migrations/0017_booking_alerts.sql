-- Reception's new-booking alert. Only Realtime membership and a paid-booking
-- index; no columns, policies, grants, triggers or booking functions change.

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'bookings'
     )
  then
    execute 'alter publication supabase_realtime add table public.bookings';
  end if;
end $$;

create index if not exists bookings_payment_paid_idx
  on public.bookings (payment_paid_at desc)
  where payment_status = 'paid';
