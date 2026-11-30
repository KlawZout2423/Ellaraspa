# Hubtel full payment at online booking — implementation plan

> **For agentic workers:** Implement task by task. Steps use checkbox (`- [x]`) syntax.

**Goal:** A guest booking online pays the full treatment price through Hubtel hosted checkout before the visit. Existing and staff bookings stay pay-at-spa.

**Spec:** `docs/superpowers/specs/2026-11-29-hubtel-full-payment-design.md`

**Architecture:** A separate payment track on `bookings` (no new booking status), a pure payment library in `src/lib/payment.ts`, server actions for starting/checking payment, a callback Route Handler that verifies with Hubtel, a daily sweep, and dashboard refund/cancel.

**Tech stack:** Next.js 16.4.3 (App Router, Cache Components), Supabase Postgres/PostgREST, zod, Tailwind, `node --test` with `--experimental-strip-types`.

## Global constraints

- **Read the Next.js docs before writing code** (`AGENTS.md`). Relevant: `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md`, `04-functions/revalidatePath.md`, `04-functions/revalidateTag.md`, `04-functions/updateTag.md`.
- **Work on a branch** (`feat/hubtel-payment`), not `main`. `main` auto-deploys. Do not push or merge without permission.
- **Credentials are the last step.** Use exactly `HUBTEL_API_ID`, `HUBTEL_API_KEY`, `HUBTEL_MERCHANT_ACCOUNT_NUMBER`, plus `CRON_SECRET`. Never `NEXT_PUBLIC_*`. Never print or commit values. Code fails clearly if they are absent; tests inject config.
- **Migration must be safe to run twice** (`add column if not exists`, `create or replace`, `drop … if exists`, `grant`).
- **No new booking status.** `bookings.status` stays `confirmed | arrived | completed | cancelled | no_show`.
- **Money is never taken twice.** Callback and settlement are idempotent; terminal payment states are immutable except `anomaly → refunded`.
- **Only Hubtel decides payment success.** Browser redirect never marks a booking paid.
- **All payment DB writes go through the service-role client** (`createAdminClient()` in `src/lib/supabase/server.ts`).
- **Testable logic lives in `src/lib/*.ts` with relative imports**, so `tests/*.test.mjs` can import it.
- Existing site style: `btn-primary`, `btn-outline`, `field`, `label`, `notice` patterns; respect reduced-motion rules.

## Review focus

1. **Unpaid bookings cannot look confirmed to a guest or staff.** `payment_status = 'none'` = pay at spa, `pending` = awaiting payment, `paid` = confirmed.
2. **A callback for an expired/cancelled booking or a mismatched amount must never silently take money.** It becomes `anomaly` with a dashboard alert and a transaction id.
3. **No slot is held forever.** Expiry runs on the next availability check, with a daily fallback; no sub-daily cron dependency.
4. **Legacy and staff bookings keep their promise.** `payment_required = false` cannot be started via Hubtel, and they keep “pay at the spa” wording.
5. **Refund & cancel is one deliberate owner action** that frees the slot and emails the guest; Hubtel failure leaves everything untouched.

---

## Task 1: Database migration for the payment track

**Files:** `supabase/migrations/0014_hubtel_payments.sql`

- [x] Add columns to `public.bookings`: `payment_required boolean not null default false`, `payment_status text not null default 'none' check (payment_status in ('none','pending','paid','failed','expired','refunded','anomaly'))`, `payment_client_reference text unique`, `payment_checkout_id text`, `payment_transaction_id text`, `payment_order_id text`, `payment_attempts smallint not null default 0`, `payment_amount numeric(12,2)`, `payment_initiated_at timestamptz`, `payment_paid_at timestamptz`, `payment_failed_at timestamptz`, `payment_failure_reason text`.
- [x] Index `payment_status` and `payment_initiated_at` for the expiry sweep.
- [x] Replace `create_booking` (same 7-argument signature) only to set `payment_required = not v_staff` on insert. Keep all validation, room locking, terms and phone-limit rules unchanged.
- [x] Extend `get_public_booking` JSON with `payment_required` and `payment_status`.
- [x] Add `security definer` RPCs, revoked from `public`/`anon`/`authenticated`, granted to `service_role`:
  - `begin_booking_payment(p_reference text, p_client_reference text, p_amount numeric)` — rechecks `payment_required`, `status = 'confirmed'`, `payment_status in ('none','failed','expired')`, `start_at > now()`; sets `pending`, increments attempts, stores reference/amount/time; returns `jsonb` with booking reference, service name, price and customer email.
  - `settle_booking_payment(p_client_reference text, p_status text, p_transaction_id text, p_order_id text, p_checkout_id text, p_amount numeric)` — refuses to overwrite terminal states; on `paid` requires amount match, writes transaction ids and `payment_paid_at`; on mismatch/cancelled booking writes `anomaly`; returns `jsonb` describing the outcome and whether to email.
  - `expire_unpaid_bookings()` — sets `pending → expired` and cancels bookings older than 15 minutes; returns the count. Cancelling must use the existing `cancelled_at` trigger path.
- [x] Document at the top: run manually in the Supabase SQL editor before deploying code; safe to re-run.

## Task 2: Pure payment library and tests (first, red)

**Files:** `src/lib/payment.ts` (new), `tests/payment.test.mjs` (new)

- [x] `PAYMENT_WINDOW_MINUTES = 15`, `STATUS_CHECK_AFTER_MINUTES = 5`, `paymentConfig()` reading the three Hubtel variables + `CRON_SECRET`, throwing a clear `HUBTEL_NOT_CONFIGURED` error when missing.
- [x] `paymentClientReference(reference, attempt)` → `EL-XXXXXXXX` then `EL-XXXXXXXX-2`, always ≤32 chars, uppercase, alphanumeric plus hyphen.
- [x] `isPayableAmount(amount)` → finite, > 0, at most 2 decimals, matches `numeric(12,2)`.
- [x] `classifyCallback(payload)` → `paid | failed | unknown`, using `ResponseCode`/`Status`; pure and testable with plain objects.
- [x] `callbackIsForBooking(payload, booking)` → amount match to the cent and client reference match; false on mismatch.
- [x] `checkoutDescription(serviceName)` → plain ASCII, safe for Hubtel's “no special characters” rule.
- [x] `paymentStateMessage(status, paymentRequired)` → the exact guest-facing line for each state (`none`, `pending`, `failed`, `expired`, `refunded`, `anomaly`, `paid`).
- [x] Tests: reference generation and length, amount boundaries, callback classification, amount/reference mismatch, ASCII description, every state message. Run `npm test` and confirm the new tests fail before the implementation is added.

## Task 3: Server actions for starting and checking payment

**Files:** `src/lib/booking-actions.ts`, `src/lib/format.ts`

- [x] Remove the `after()` email block from `createPublicBooking`; `create` returns `{ ok, reference, id }` unchanged otherwise.
- [x] Add `"use server"` action `startBookingPayment(reference: string)`: `begin_booking_payment` RPC via admin client, build Hubtel checkout request with Basic auth from `paymentConfig()`, `merchantAccountNumber`, `callbackUrl = /api/payments/hubtel/callback`, `returnUrl = /book/<ref>?payment=returned`, `cancellationUrl = /book/<ref>?payment=cancelled`, unique client reference, `totalAmount`, plain-ASCII `description`; return `{ ok, checkoutUrl }` or a friendly error. Never expose the API key.
- [x] Add `getPaymentStatus(reference: string)`: public read of the booking's payment fields; when `pending` and older than 5 minutes, call Hubtel's status endpoint and settle through `settle_booking_payment`; return the current state. Public callers learn only state, not transaction ids.
- [x] Add error codes to `ERRORS` in `src/lib/format.ts`: `HUBTEL_NOT_CONFIGURED` → “Online payment isn't set up yet. Please call us to book.”; `PAYMENT_NOT_AVAILABLE` → “This booking doesn't need online payment.”; `PAYMENT_WINDOW_CLOSED` → “The payment time has passed. Please book again.”; `PAYMENT_START_FAILED` → “Couldn't start payment. Please try again.”; `PAYMENT_NOT_FOUND` → “Booking not found.”
- [x] Guard: prices ≤ 0 are refused with a call-us message; no checkout is created for them.

## Task 4: Booking screen starts payment

**Files:** `src/components/booking/booking-wizard.tsx`

- [x] Final button text `Confirm & pay`; under it “You'll be taken to Hubtel to pay the full price securely”.
- [x] After `createPublicBooking` succeeds, call `startBookingPayment(res.reference)`. If it fails, show the error on the same screen but keep the booking reference visible so the guest can retry with a new **“Pay now”** button rather than re-entering details.
- [x] On success, `window.location.assign(checkoutUrl)`. Keep the existing history reset and router push for non-payment errors.
- [x] Do not put any Hubtel URL or credential in client state beyond the returned checkout URL.

## Task 5: Hubtel callback Route Handler

**Files:** `src/app/api/payments/hubtel/callback/route.ts` (new)

- [x] `POST` handler using the Web Request/Response API (`route.md`). Parse JSON defensively; always answer 200 quickly for duplicates and invalid payloads.
- [x] Optional IP check against Hubtel's documented callback IP as an extra layer; never the only check.
- [x] Find the booking by `payment_client_reference`, verify amount and reference, then query Hubtel's transaction-status endpoint with server credentials before marking paid.
- [x] Call `settle_booking_payment`; on `paid`, send the confirmation email from `src/lib/email.ts` (moved out of booking creation) using stored booking data and settings; never let email failure fail the callback.
- [x] `revalidatePath("/dashboard", "layout")` and `revalidatePath(\`/book/${reference}\`)` on a state change.
- [x] Log only non-sensitive identifiers; no keys in logs.

## Task 6: Expiry, lost callbacks and fallback sweep

**Files:** `src/lib/booking-actions.ts`, `src/app/api/payments/recheck/route.ts` (new), `vercel.json` (new)

- [x] Call `expire_unpaid_bookings()` before availability reads (server action `getAvailability`) and from the guest booking read, so freed slots appear immediately.
- [x] `GET /api/payments/recheck` guarded by `Authorization: Bearer <CRON_SECRET>`; calls `getPaymentStatus` for all `pending` rows older than 5 minutes via admin client; idempotent.
- [x] `vercel.json` with a **daily** cron only (Hobby-compatible).
- [x] Comments explaining why there is no 5-minute cron and where the on-demand checks happen.

## Task 7: Guest booking page payment states

**Files:** `src/app/(site)/book/[reference]/page.tsx`, new small client component if needed

- [x] Read `payment_required`/`payment_status` from `get_public_booking`.
- [x] `paid` → existing confirmed page; `none` → existing pay-at-spa page; `pending` → “Payment is being confirmed” with **“Check payment status”** and **“Pay now”** buttons; `failed`/`expired` → “Payment didn't go through” with **“Pay now”**; `refunded` → “This payment was refunded. Please contact us.”; `anomaly` → “We're checking your payment. Please don't pay again; contact us.”
- [x] Price line says “paid at booking” only when `payment_required = true`.
- [x] Change/cancel requests offered only for `paid` or `none` bookings.
- [x] Short polling (≤60s) via `getPaymentStatus` is acceptable; respect reduced motion.

## Task 8: Dashboard visibility and refund & cancel

**Files:** `src/app/dashboard/bookings/page.tsx`, `src/app/dashboard/bookings/[id]/page.tsx`, `src/app/dashboard/bookings/[id]/booking-controls.tsx`, `src/app/dashboard/actions.ts`, `src/lib/format.ts`

- [x] Payment badge beside the status pill: `Pay at spa` / `Awaiting payment` / `Paid` / `Payment failed` / `Expired` / `Refunded` / `Needs review`.
- [x] `anomaly` bookings show the stored transaction id and a clear “Needs review” alert.
- [x] Owner-only **“Refund & cancel”** button for `paid` or `anomaly`; confirmation: “Refund this payment and cancel the booking? The time will be freed and the guest notified.”
- [x] Server action calls Hubtel refund with stored transaction/order id, then sets `payment_status = 'refunded'`, cancels the booking, emails the guest if an address exists, `refresh()` and `revalidatePath`. On Hubtel failure, nothing changes and the owner sees a plain error.
- [x] No status filter or label changes elsewhere in the dashboard.

## Task 9: Terms, copy and environment documentation

**Files:** `src/lib/terms.ts`, `src/lib/email.ts`, `src/lib/messages.ts`, `.env.example`, `README.md`

- [x] Bump `TERMS_VERSION` to `2026-11-29`; update `HOUSE_RULES` and the “Bookings, payment and refunds” section: full price at booking via Hubtel, refund only if Elara cancels, otherwise rebook without refund.
- [x] Confirmation email/WhatsApp wording says payment was received; no “pay at the spa” for paid bookings.
- [x] `.env.example` adds commented placeholders for `HUBTEL_API_ID`, `HUBTEL_API_KEY`, `HUBTEL_MERCHANT_ACCOUNT_NUMBER`, `CRON_SECRET` — no values.
- [x] README notes online payment is enabled for new online bookings, credentials are server-only, and the SQL migration must be applied before deploy.

## Task 10: Verification and handover

- [x] `npm run typecheck`, `npm test`, `npm run lint`, `npm run build` all pass (pre-existing `tests/time.test.mjs` lint warnings are acceptable).
- [ ] Sandbox end-to-end if credentials are available: book → checkout → callback → paid page; failed payment → retry; expiry frees the slot. Blocked until real Hubtel credentials are supplied.
- [x] Confirm no string `HUBTEL_API_KEY` value appears in client bundles (`next build` output) and no key in git status/diff.
- [x] Write a short handover: migration must be run in Supabase, then add the three env vars in Vercel, then restart/redeploy. Do not merge or push without permission.
