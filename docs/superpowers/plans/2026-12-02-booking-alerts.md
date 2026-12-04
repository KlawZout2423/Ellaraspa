# Receptionist new-booking alerts implementation plan

> **For agentic workers:** Implement task by task. Steps use checkbox (`- [ ]`) syntax.

**Design:** `docs/superpowers/specs/2026-12-02-booking-alerts-design.md`

**Goal:** A signed-in staff dashboard gets a live, audible alert and an unread badge when an online booking's Hubtel payment is confirmed, without changing the booking or payment flow.

**Branch:** `feat/booking-alerts`, from `main`.

## Global constraints

- Read the Next.js docs before writing code (`AGENTS.md`). Relevant: Suspense boundaries for cookie reads under `cacheComponents`, and client components.
- No new dependency. Realtime uses the existing `@supabase/supabase-js`/`@supabase/ssr`.
- Do not change `create_booking`, `start_booking_payment`, the Hubtel callback, `settle_booking_payment`, refunds or any payment column.
- Do not change `acknowledged_at` or the existing Needs attention list.
- Migrations must be safe to run twice, and must be applied by hand before the code ships.
- Testable logic stays in `src/lib/*.ts` with relative imports so `tests/*.test.mjs` can load it.
- Alerts only for `source = 'online'`, `status = 'confirmed'`, `payment_status = 'paid'`.
- Read state and mute state are per staff browser, never written to the database.
- Write each test before the code it covers; run it and see it fail first.

## Task 1: Pure alert rules

**Files:** create `tests/booking-alerts.test.mjs`, `src/lib/booking-alert-rules.ts`.

- [ ] Write tests for: qualification (paid + confirmed + online only); row-to-alert mapping; upsert replaces in place and caps the list; removal; unread counting; read-ID parsing (bad JSON, non-array, non-strings, duplicates, cap); read-ID merging and cap; storage key names.
- [ ] Run `npm test` and confirm the new tests fail because the module is missing.
- [ ] Implement `BookingAlertRow`, `BookingAlert`, `ALERT_LIMIT`, `READ_LIMIT`, `isPaidOnlineBooking`, `toBookingAlert`, `upsertAlert`, `removeAlert`, `parseReadIds`, `addReadIds`, `countUnread`, `readStorageKey`, `muteStorageKey`. No `server-only`, no Next imports.
- [ ] Run `npm test` and confirm the new tests pass.

## Task 2: Server query

**Files:** create `src/lib/booking-alerts.ts`.

- [ ] `import "server-only"`.
- [ ] `getRecentBookingAlerts()` uses the signed-in staff client and selects `id, reference, customer_name, service_name, start_at, created_at, payment_paid_at, status, source, payment_status` where `source = 'online'`, `status = 'confirmed'`, `payment_status = 'paid'`, `payment_paid_at >= now - 24h`, ordered by `payment_paid_at` descending, limited to `ALERT_LIMIT`.
- [ ] On any query error, log a warning and return `[]`; the dashboard must never fail because of alerts.
- [ ] Map rows with `toBookingAlert`.

## Task 3: Browser client and chime

**Files:** create `src/lib/supabase/client.ts`, `src/lib/chime.ts`.

- [ ] `createBrowserSupabaseClient()` returns a lazily created `createBrowserClient` singleton from `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Throw a clear error only when actually called without configuration.
- [ ] `unlockAudio()` creates/resumes the `AudioContext` on a user gesture.
- [ ] `playChime()` plays a short two-note sine chime with an exponential envelope and returns `false` when the context is unavailable or still suspended, so the UI can offer Enable sound.

## Task 4: Dashboard provider, toast and sound toggle

**Files:** create `src/app/dashboard/booking-alerts.tsx`.

- [ ] `"use client"`. Export `BookingAlertsProvider`, `useBookingAlerts` and `SoundToggle`.
- [ ] Props: `initialAlerts`, `staffId`, `timezone`.
- [ ] Hydrate read IDs and mute state with `useSyncExternalStore` over `localStorage` (no setState in effects, no hydration mismatch). Initial alerts are seeded as already seen, so a page load never chimes.
- [ ] Subscribe once to `postgres_changes` UPDATE events on `public.bookings`.
- [ ] On a qualifying row: upsert the alert, mark it seen, toast it (max 3) and chime once if sound is on. If the booking no longer qualifies (cancelled/refunded), remove it.
- [ ] Never chime twice for the same booking in one mount. Re-read recent alerts on `SUBSCRIBED` without chiming, then merge them in.
- [ ] Mark a new alert read immediately when the staff member is already on `/dashboard/bookings`.
- [ ] Unlock audio on the first pointer or key press.
- [ ] Render a fixed, dismissible, `aria-live="polite"` toast with guest, treatment, spa-local time, a Paid badge, an Open booking link, Mute/Enable sound and Mark all read.
- [ ] Provide `unreadCount`, `muted`, `toggleMuted`, `markAllRead`, `enableSound` through context.
- [ ] `SoundToggle` shows a speaker icon, exposes `aria-pressed`, and plays a test chime when unmuting.

## Task 5: Wire into the dashboard

**Files:** create `src/app/dashboard/alerts-panel.tsx`; edit `src/app/dashboard/layout.tsx`, `src/app/dashboard/nav.tsx`.

- [ ] `AlertsPanel` is an async server component: `requireStaff()`, `getSettings()` and `getRecentBookingAlerts()` in parallel, then renders the client provider around `children`.
- [ ] Keep the static header and logo outside Suspense. Wrap `AlertsPanel` around the nav and footer in a `<Suspense>` with the existing `h-9` fallback.
- [ ] Add the unread badge to the Bookings item in both mobile and desktop nav, capped at `9+`, with screen-reader text. When nothing is unread, the item is unchanged.
- [ ] On any `/dashboard/bookings` path, mark all alerts read.
- [ ] Add the mobile sound toggle to the mobile nav row and the desktop toggle to the sidebar footer.

## Task 6: Realtime migration

**Files:** create `supabase/migrations/0017_booking_alerts.sql`, `tests/booking-alerts-migration.test.mjs`.

- [ ] Write the migration test first: guards on `pg_publication`, `pg_publication_tables`, adds `public.bookings` to `supabase_realtime`, creates the paid index idempotently, and touches no columns, policies, grants or functions.
- [ ] Run the test and see it fail.
- [ ] Implement the migration with a `do $$ ... $$` block and `create index if not exists`.
- [ ] Run `npm test`.

## Task 7: Documentation and gates

**Files:** edit `README.md`.

- [ ] Add `0017_booking_alerts.sql` to the ordered migration list.
- [ ] Document the alert behaviour, the Realtime requirement, and that it fires only after Hubtel confirms payment.

## Task 8: Verification

- [ ] `npm test`
- [ ] `npm run typecheck`
- [ ] `npm run lint`
- [ ] `npm run build`
- [ ] Review the diff to confirm no booking/payment file changed.

## Manual check (needs a live Supabase project)

- [ ] Apply `0017_booking_alerts.sql`.
- [ ] Two staff dashboards open.
- [ ] Online booking with payment pending: no chime, no badge.
- [ ] `settle_booking_payment` marks it paid: one chime, one toast, badge in both tabs.
- [ ] Another update to the same booking: no second chime.
- [ ] Open Bookings: badge clears and survives reload.
- [ ] Mute: next paid booking is silent but still badged.
- [ ] Refund or cancel: the alert disappears.
