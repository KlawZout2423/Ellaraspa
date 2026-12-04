# Receptionist new-booking alerts — design

Date: 2026-12-02. Status: draft for approval. Size: a small change (one migration, one browser client, one dashboard provider, one nav badge, tests).

## Intent

Reception should know the moment a **paid online booking** arrives, without refreshing the dashboard. The alert must be audible, visible as an unread badge, and must not imply that an unpaid checkout is a confirmed visit.

The owner chose: chime **after Hubtel confirms payment**, not when the slot is first held.

## Goals

- A signed-in staff dashboard receives a live alert when `bookings.payment_status` becomes `paid` for an online booking.
- The alert plays a short chime once per booking and shows a toast with the guest, treatment and appointment time.
- The **Bookings** item in the dashboard navigation shows an unread count.
- The alert shows live payment state; a later cancellation/refund removes it.
- Opening the Bookings page, or the toast's booking link, clears the unread state.
- Sound can be muted, and the choice survives a reload.
- Keep the existing booking and Hubtel flow untouched.

## Non-goals

- No alert for `source = 'staff'` bookings.
- No alert for unpaid, pending, failed, expired or refunded bookings.
- No email, SMS, WhatsApp or push notification.
- No server-side per-staff read state or cross-device sync; read state is per browser.
- No change to booking statuses, payment columns, RPCs, callbacks, rechecking or refunds.
- No browser notification permission prompt.

## Anti-goals

- Chiming when a slot is merely held, before Hubtel confirms money.
- Chiming twice for the same booking, including across dashboard navigations.
- Hiding an unpaid or failed payment behind a "new booking" badge.
- Making the dashboard unusable or noisy when several bookings arrive together.
- Reading or writing payment records with anything other than the existing staff-scoped client.

## How it works today (what this touches)

- `create_booking` inserts an online booking as `status = 'confirmed'`, `source = 'online'`, `payment_required = true`, `payment_status = 'none'`. The guest is then sent to Hubtel.
- `settle_booking_payment` is the only successful-payment path. It sets `payment_status = 'paid'` and `payment_paid_at`. It is called by the Hubtel callback and by the status recheck, so the alert works for both.
- `bookings` already has `payment_paid_at`, a staff-select RLS policy, and `grant select on public.bookings to authenticated`.
- `bookings` is **not** in the `supabase_realtime` publication, and the dashboard currently has no browser Supabase client or Realtime subscription.
- The dashboard layout (`src/app/dashboard/layout.tsx`) persists across dashboard navigation, making it the correct single mount point for the subscription.
- `DashboardNav` (`src/app/dashboard/nav.tsx`) renders both the mobile and desktop navigation from one item list, so one badge implementation covers both.
- The existing "Needs attention → New online bookings" list still covers unpaid holds and `acknowledged_at`; this feature does not replace or change it.

## Constraints

- Next.js 16.4 App Router with Cache Components, React 19.3, Tailwind 4, Supabase JS 2.118 and `@supabase/ssr`.
- Dynamic data in the dashboard must stay inside Suspense-friendly async components, following the existing `StaffNav`/`StaffFooter` pattern.
- Realtime `postgres_changes` respects RLS. Staff can already select all bookings, so no policy change is needed.
- Database migrations are applied by hand in the Supabase SQL editor before the code is deployed.
- Browsers block audio until a user gesture. The chime must unlock on the first interaction, and the UI must make that visible rather than failing silently.
- Tests run with `node --experimental-strip-types` over `tests/*.test.mjs`; testable logic must live in `src/lib/*.ts` with relative imports.

## Approaches

1. **Realtime on the bookings table (chosen).** Add `bookings` to the Realtime publication and add one index. The browser subscribes to UPDATE events and keeps only paid, confirmed, online bookings. Smallest change, uses the existing settlement path and RLS, and no new tables or triggers. Trade-off: each staff dashboard receives booking updates, but only staff can receive them and the client filters what matters.
2. **Database trigger plus private broadcast.** A trigger sends a small payload when payment becomes paid. Less data on the wire, but adds a trigger, Realtime Authorization policies and a dependency on newer broadcast helpers. Rejected as more moving parts for a one-room spa.
3. **Dedicated `booking_alerts` table.** A trigger inserts an alert row and clients subscribe to it. Enables server-side read state, but duplicates booking data and adds a table, RLS and a trigger. Rejected for this scope.

## How it will be built

### Database

New migration `supabase/migrations/0017_booking_alerts.sql`:

- Add `public.bookings` to the `supabase_realtime` publication if it is not already there, guarded so it is safe to run twice.
- Add `bookings_payment_paid_idx` on `(payment_paid_at desc) where payment_status = 'paid'` for the recent-alert query.
- No column, RLS, grant, function or trigger changes.

### Server query and pure rules

- `src/lib/booking-alert-rules.ts` holds the serialisable `BookingAlert` type and pure helpers: convert a booking row to an alert, decide whether a row qualifies, upsert/remove alerts, parse and cap read IDs, and count unread.
- `src/lib/booking-alerts.ts` is server-only. It uses the signed-in staff client to load up to 20 paid online bookings created in the last 24 hours, ordered by `payment_paid_at` descending. Failures return an empty list and log a warning; alerts must never break the dashboard.

### Browser client

- `src/lib/supabase/client.ts` exports a lazily created `createBrowserClient` singleton. It is only called inside client effects, so no cookies or browser APIs run during server rendering.

### Dashboard provider

- `src/app/dashboard/booking-alerts.tsx` is a client provider mounted once in `dashboard/layout.tsx`.
- It receives `initialAlerts`, `staffId` and the spa timezone from an async server component wrapped in Suspense.
- On mount it hydrates read IDs and the mute choice from `localStorage` (keys scoped by staff ID), then subscribes to `postgres_changes` UPDATE events on `public.bookings`.
- On a paid, confirmed, online update: add or update the alert, show the toast, and chime only if that booking ID has not been seen in this mount. Initial alerts are seeded as seen, so loading the dashboard never chimes.
- On a cancellation, refund or non-paid change: remove the alert if it no longer qualifies. Later updates never chime again.
- On a channel reconnect, re-read the recent alerts without chiming, recovering events missed while offline.
- The provider exposes the unread count and mute controls through context. It renders a fixed, dismissible toast with the guest, treatment, time, payment badge and a direct link to the booking. The toast's link marks that alert read.
- Navigating to any `/dashboard/bookings` path marks the current alerts read; a new paid booking arriving while already on that page is marked read after being announced, because the staff member is already looking at bookings.
- Read IDs and mute state are written back to `localStorage` best-effort; storage failures are ignored.

### Chime

- A small Web Audio helper generates a two-note chime with a short envelope; no audio asset is added.
- Sound is on by default. The first pointer or key press creates/resumes the audio context; a speaker toggle in the mobile header and desktop sidebar footer mutes, unmutes and plays a test chime. The choice is persisted per staff member.
- If the browser has not allowed audio yet, the toast says so and offers an **Enable sound** button instead of pretending a chime played.

### Navigation badge

- `DashboardNav` consumes the provider context and renders the unread count on the **Bookings** item in both mobile and desktop layouts, capped visually at `9+`, with screen-reader text.
- When there is nothing unread, the item looks exactly as it does today.

### Unread model

- `localStorage` per staff member: `elara:booking-alerts:read:v1:<staffId>` holds up to 200 recent booking IDs.
- Unread = current alerts whose ID is not in that set.
- Initial render shows no badge until read state has hydrated, avoiding a false flash on first paint.
- Opening Bookings, clicking the toast link, or the **Mark all read** control in the toast clears the relevant IDs.
- A full reload with unread alerts shows the badge after hydration; the chime does not replay.

## Tests and verification

- New `tests/booking-alerts.test.mjs` covers: only paid + confirmed + online qualifies; staff and unpaid/refunded rows do not; upsert updates in place and caps the list; removal when a booking is cancelled; unread counting; read-ID parsing, dedupe and cap.
- `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`.
- Manual, against a Supabase project with the migration applied:
  1. Open two staff dashboards.
  2. Create an online booking; confirm no chime while payment is pending.
  3. Settle the payment through Hubtel sandbox (or set a test row to `paid` through the existing service-role path); confirm one chime, one toast, and an unread badge in both tabs.
  4. Confirm a second update to the same booking does not chime again.
  5. Open Bookings; confirm the badge clears and survives reload.
  6. Mute; confirm the next paid booking is silent but still badged.
  7. Refund or cancel; confirm the alert disappears.
- Re-run the existing payment, route and operations tests to prove the booking/Hubtel flow is unchanged.

## Left to the builder

- Exact chime timbre, toast styling and badge placement details, following the existing forest/gold dashboard language and reduced-motion conventions.
- The 24-hour / 20-alert window is a sensible default; adjust only if the owner wants a longer history.
- Whether to show a "live" / "reconnecting" indicator if the channel drops; Supabase reconnects automatically.
- Apply `0017_booking_alerts.sql` to the live project before deploying the code.
