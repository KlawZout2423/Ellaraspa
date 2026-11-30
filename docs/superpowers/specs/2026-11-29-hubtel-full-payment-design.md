# Elara Spa: take full payment at online booking with Hubtel

Date: 2026-11-29. Status: draft for approval. Size: a project (booking screen, checkout redirect, callback, cron, database migration, terms, dashboard badges).

## Why this exists

The owner wants guests to pay the **full treatment price when they book online**, not at the spa afterwards. `HUBTEL_CLIENT_ID` and `HUBTEL_CLIENT_SECRET` exist in `.env.local` but no code uses them; Hubtel documents those as SMS credentials, so the payment credentials are a deliberate final step (see "Credentials"). All 11 live services now have real prices, so every bookable treatment can be charged.

## Goals

- The final booking button reads **“Confirm & pay”** and takes the guest to Hubtel's hosted checkout.
- The full price is collected before the visit; a booking that is not paid is not treated as a confirmed visit.
- Payment result is decided by Hubtel's callback, verified server-side, never by the browser redirect.
- The guest lands back on their booking page with a clear state: paid, still processing, or payment failed with a retry.
- The spa can see unpaid bookings at a glance and can refund a paid booking from the dashboard.

## Non-goals

- Direct Mobile Money prompts from our own server (`rmp.hubtel.com` returned 403 here; Hubtel allowlists IPs and Vercel has no fixed IP).
- Deposits, partial payments, promo codes, tips, or paying for special packages online. Packages remain phone/WhatsApp only.
- Changing staff-created walk-in/phone bookings: those stay pay-at-spa.
- A custom card form or storing card details. Hubtel hosts the payment page.
- Accounting exports, receipts as PDF, or automatic refunds on cancellation (refund stays an explicit owner action).

## Anti-goals (a failure even if it technically works)

- A booking marked confirmed in the guest's mind while no money has arrived.
- Money taken twice for one booking, or a callback from a third party marking a booking paid.
- A booking page that says “confirmed” and sends a confirmation email before payment succeeds.
- A slot held forever by someone who abandons checkout.
- Hidden failure: Hubtel's callback is lost and nobody checks the transaction status.
- Putting the API key, API secret or callback secret in client code.

## How it works today (what this touches)

- `/book` runs `BookingWizard` (`src/components/booking/booking-wizard.tsx`): three screens, final button **“Confirm booking”** at line 498, with “Payment is taken at the spa after your treatment” at line 504.
- `createPublicBooking` (`src/lib/booking-actions.ts`) validates with zod, calls the `create_booking` RPC as anon, and sends the confirmation email in `after()` before returning. That email must move to the payment-success path.
- `create_booking` (latest version in `supabase/migrations/0013_phone_limit_digits.sql`) inserts a booking with status `confirmed`, copies `services.price`, records the terms version, and limits a phone to 3 upcoming bookings.
- `bookings.status` is `confirmed | arrived | completed | cancelled | no_show` (`src/lib/types.ts:3`). It is used throughout the dashboard, reports, attention lists and timeline; adding a new status would touch all of them.
- `get_public_booking` (`run_all_remaining.sql:77`) is the guest's read path for `/book/[reference]`; `HEADLINE` and `Timeline` there assume `confirmed`.
- `get_availability`/`assign_room` treat every status except `cancelled` as occupying a room, so an unpaid booking correctly holds its slot until we cancel it.
- `src/lib/terms.ts` holds `TERMS_VERSION`, `HOUSE_RULES`, and the “Bookings, payment and refunds” section; all three need the new wording and a version bump.
- `.env.example` lists Supabase, Resend and site URL; no Hubtel variables yet.
- `src/lib/supabase/server.ts` has `createAdminClient()` (service role) for server-only writes.
- `revalidateTag` works in Route Handlers; `updateTag` only in Server Actions (`node_modules/next/dist/docs/.../revalidateTag.md`, `updateTag.md`).

## Constraints

- Next.js 16.4.3 with Cache Components, React 19.3, Tailwind 4, Supabase. `AGENTS.md` requires reading `node_modules/next/dist/docs/` before writing code; Route Handlers and cache invalidation are the relevant guides.
- Hubtel payment APIs need an **API ID + API key** (HTTP Basic), a **collection account number** in the path, and an **allowlisted server IP** for direct debit. The hosted checkout host (`payproxyapi.hubtel.com`) answered from this machine; direct debit (`rmp.hubtel.com`) returned 403.
- Hubtel's documented callback IPs: `108.129.40.25` for Online Checkout. Hubtel requires a transaction status check when no callback arrives within five minutes.
- Hubtel checkout requires: `totalAmount`, `description`, `callbackUrl`, `returnUrl`, `cancellationUrl`, `merchantAccountNumber`, unique `clientReference` (max 32 chars). Amounts are GHS with at most 2 decimals.
- The live site is on Vercel; there is no `vercel.json` today, so scheduled work needs one.
- Database changes are applied by hand in the Supabase SQL editor, before the code that needs them goes live.
- Tests: `npm test` runs `node --experimental-strip-types` over `tests/*.test.mjs`; testable logic must live in `src/lib/*.ts` with relative imports.

## Approaches considered

1. **Hosted checkout (chosen).** Booking is created, then the guest is sent to Hubtel's page for Mobile Money/card/wallet/QR. Callback confirms our side. No IP allowlisting for our server, keys stay server-side, and all Hubtel payment methods come for free. Trades a brief redirect for robustness.
2. **Direct Mobile Money prompt on our page.** Nicer on-site feel, but `rmp.hubtel.com` is IP-allowlisted (403 from here), supports only MoMo, and needs us to handle the OTP prompt and more failure states. Rejected.
3. **Booking first, payment link by SMS/email afterwards.** Simplest code, but it is not full payment at booking and gives the guest an unpaid confirmed booking. Rejected by the owner's answer.

## The design

### Status model (deliberate choice)

Keep `bookings.status` as it is. A new `awaiting_payment` status would ripple into the dashboard filters, reports, attention lists, timeline, `BookingStatus` type, status colours, and the request-change RPC. Instead add a **separate payment track** on the same row:

```
payment_required       boolean not null default false  -- true only for newly created online bookings
payment_status        text not null default 'none'
  check (payment_status in ('none', 'pending', 'paid', 'failed', 'expired', 'refunded', 'anomaly'))
payment_client_reference text unique      -- what we send as Hubtel clientReference
payment_checkout_id      text              -- Hubtel checkoutId
payment_transaction_id   text              -- Hubtel transaction id, needed for refunds
payment_order_id         text              -- Hubtel OrderId/SalesInvoiceId, needed for refunds
payment_attempts         smallint not null default 0
payment_amount           numeric(12,2)     -- amount we asked Hubtel to collect
payment_initiated_at     timestamptz
payment_paid_at          timestamptz
payment_failed_at        timestamptz
payment_failure_reason   text
```

This is a builder call, not an owner decision: it avoids touching the whole dashboard for a payment state. The guest-facing wording still makes the distinction clear; an unpaid booking is `status = 'confirmed'` but `payment_status = 'pending'` and is never called “confirmed” to the guest.

`payment_status = 'none'` means **pay at the spa**. Existing upcoming online bookings and all staff-created bookings keep that promise; there is no backfill and no request for re-consent. Only newly created online bookings move to `pending`. Change/cancel requests stay available for `none` and `paid` bookings. The dashboard badge reads “Pay at spa” for `none`, not “Unpaid”. `anomaly` means money needs owner review (see below).

New migration `supabase/migrations/0014_hubtel_payments.sql` adds these columns, replaces `create_booking` (same 7-argument signature) so non-staff bookings set `payment_required = true`, indexes `payment_status` and `payment_client_reference`, adds `payment_required`/`payment_status` to `get_public_booking`, and grants no new direct write access to anon/authenticated. All payment writes go through server code using `createAdminClient()`.

### Guest flow

1. Screens 1–3 are unchanged except the last screen: the button becomes **“Confirm & pay”**, the line under it becomes “You'll be taken to Hubtel to pay the full price securely”, and the terms tick-box is still required.
2. `createPublicBooking` still validates and calls `create_booking`, but with the email step removed. It returns `{ ok, reference, id }` as before.
3. Immediately after a successful booking, the client calls a new server action `startBookingPayment(reference)`:
   - reads the booking with the service-role client, requires `payment_required = true`, `payment_status` in `('none', 'failed', 'expired')`, `status = 'confirmed'`, and `start_at` still in the future; legacy and staff bookings (`payment_required = false`) are refused;
   - refuses prices <= 0 with “Please call us to book this treatment”;
   - builds `clientReference` from the booking reference (first attempt `EL-XXXXXXXX`, retries `EL-XXXXXXXX-2`, max 32 chars), stores it with amount, attempt count and `payment_initiated_at`, then calls `POST https://payproxyapi.hubtel.com/items/initiate` with Basic auth and `merchantAccountNumber`;
   - `description` is plain ASCII: `Elara Spa - <service name>` stripped of special characters;
   - `returnUrl` = `https://www.myelaraspa.com/book/<reference>?payment=returned`, `cancellationUrl` = the same page with `?payment=cancelled`, `callbackUrl` = `https://www.myelaraspa.com/api/payments/hubtel/callback`;
   - returns `checkoutUrl`; the client assigns `window.location.href` to it.
   - If the Hubtel call fails, the action returns a friendly error and leaves the booking unpaid so the guest can press **“Pay now”** again.
4. Hubtel's callback POSTs the result to `/api/payments/hubtel/callback` (Route Handler). It:
   - parses `ClientReference`, `Amount`, `Status`/`ResponseCode`, `TransactionId`, `CheckoutId`, `OrderId`/`SalesInvoiceId`;
   - looks up the booking by `payment_client_reference`, checks the amount matches `payment_amount` to the cent, and refuses to change anything if `payment_status` is already terminal (idempotent);
   - treats only `ResponseCode = '0000'` / `Status = 'Success'` as paid; other final codes set `payment_status = 'failed'`;
   - before marking paid, queries Hubtel's transaction status endpoint with our server credentials so a forged POST cannot mark a booking paid (IP allowlisting of `108.129.40.25` is an extra layer, not the only check);
   - on paid, writes `payment_status = 'paid'`, `payment_paid_at`, transaction ids, sends the booking confirmation email (moved out of `createPublicBooking`), and revalidates `/dashboard` and `/book/<reference>`;
   - **if the booking was already cancelled/expired, or the amount does not match**, it does not move money or mark paid: it sets `payment_status = 'anomaly'`, stores the transaction id, and surfaces a visible alert on the dashboard booking. No silent auto-refund. The owner refunds and cancels from the booking page using the action below;
   - returns 200 quickly. Invalid or duplicate callbacks also return 200 so Hubtel stops retrying.
5. The return URL reloads `/book/[reference]`. `get_public_booking` now carries `payment_status`; a small client component shows:
   - `paid` → the existing confirmed page;
   - `pending` → “Payment is being confirmed” with a **“Check payment status”** button that calls a `getPaymentStatus(reference)` server action (short polling for up to ~60s is acceptable), plus **“Pay again”** after the hold expires;
   - `failed`/`expired` → “Payment didn't go through” with **“Pay again”**;
   - `refunded` → “This payment was refunded. Please contact us.”
   - `anomaly` → “We're checking your payment. Please don't pay again; contact us.”;
   - `none` → the existing “pay at the spa” page, unchanged.
   Change/cancel requests are offered when `payment_status` is `paid` or `none`.
6. **No sub-daily cron is required** (Vercel Hobby only allows daily schedules). Instead:
   - `get_availability` first calls a small SQL function that expires `pending` bookings older than 15 minutes (`payment_status = 'expired'`, status `cancelled`), so a released slot is visible on the next availability check; the guest page does the same for its own booking. This keeps the 3-bookings-per-phone guard honest.
   - `getPaymentStatus(reference)` calls Hubtel's status endpoint when a `pending` row is older than 5 minutes, so a lost callback is settled when the guest returns or staff opens the booking. The booking detail page does the same on load.
   - A daily Route Handler `/api/payments/recheck` (`Authorization: Bearer <CRON_SECRET>`, `vercel.json` cron) is a best-effort sweep for anything nobody opens. It is idempotent and writes only through the service-role client.
   - If Hubtel later reports success on an expired booking, the callback's `anomaly` rule applies.

### Dashboard and staff

- Bookings list and booking detail show a small “Pay at spa” / “Awaiting payment” / “Paid” / “Refunded” / “Needs review” badge next to the status pill, reading `payment_status`; no status filter changes.
- `anomaly` rows show a prominent alert on the booking detail page with the stored transaction id, so the owner can refund and cancel deliberately.
- Booking detail gets an owner-only **“Refund & cancel”** button when `payment_status = 'paid'` or `'anomaly'`. Confirmation copy: “Refund this payment and cancel the booking? The time will be freed and the guest notified.” The server action uses Hubtel's refund endpoint with the stored transaction/order id, then sets `payment_status = 'refunded'`, cancels the booking (frees the slot), emails the guest if they have an address, and revalidates. It shows a clear failure if Hubtel refuses and leaves the booking untouched.
- Confirmation emails and WhatsApp text keep today's wording for paid bookings only.

### Terms

Bump `TERMS_VERSION` to `2026-11-29` and update:
- `HOUSE_RULES`: “The full price is paid when you book. Booked sessions are not refundable, but can be rebooked.”
- Terms section “Bookings, payment and refunds”: payment is collected in full at booking through Hubtel; if Elara cancels, the payment is refunded; if the guest cannot come, tell us early and we will rebook, with no refund.
- Booking screen line under the button changes to “You'll be taken to Hubtel to pay the full price securely”. `/book/[reference]` shows “paid at booking” when `payment_required = true`, and keeps “pay at the spa” for legacy and staff bookings.

### Credentials (final step)

Add to `.env.example`: **`HUBTEL_API_ID`, `HUBTEL_API_KEY`, `HUBTEL_MERCHANT_ACCOUNT_NUMBER`** (the names Eugene will use), plus `CRON_SECRET`, and `NEXT_PUBLIC_SITE_URL` already there for absolute URLs. A Hubtel callback signing secret is optional and only if one is issued. `HUBTEL_CLIENT_ID` and `HUBTEL_CLIENT_SECRET` stay unused for payments. The three chosen payment variables are not in `.env.local` yet; values are supplied at the end, and until then the code fails with a clear server error rather than a silent fake success. Do not commit real values. The Cloudflare 403 on `business.hubtel.com/login` is why this is last: get the payment credentials from the Hubtel dashboard or support.

### Tests and verification

- `tests/payment.test.mjs`: amount formatting/validation, clientReference generation and uniqueness per attempt, callback payload classification (success/failure/duplicate/amount mismatch), expiry rules. Pure logic goes in `src/lib/payment.ts` with relative imports.
- `npm run typecheck`, `npm test`, `npm run lint`, `npm run build`.
- Local end-to-end with Hubtel **sandbox** credentials if obtainable: book → checkout → callback → paid page; failure → retry; expired slot released.
- Production smoke test after real credentials are installed, with one small live booking before announcing the change.

## What is left to the builder

- Exact Hubtel status-check and refund endpoint paths and payloads, confirmed against the current docs at implementation time.
- Whether Hubtel issues a callback signing secret for this account; implement IP check plus status verification either way.
- Polling interval and UI wording polish, following the site's existing styles and reduced-motion rules.
- Apply the SQL migration manually to the live Supabase project before deploying the code.
