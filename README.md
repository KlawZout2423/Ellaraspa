# Elara Spa

Online booking for Elara Spa: a public website where guests book treatments, and a staff
dashboard for reception and the owner.

**Stack:** Next.js 16 (App Router, Cache Components) · Supabase (Postgres + Auth) · Tailwind CSS 4 · Vercel

## What it does

| Who | Can |
| --- | --- |
| Guests | Browse treatments, pick a date and a genuinely free one-hour slot, book with name + phone (email optional), get a confirmation page with a reference, send their booking to the spa on WhatsApp, ask to cancel or change |
| Receptionist | Day schedule, Needs attention list (guest requests, new online bookings, tomorrow's reminders), WhatsApp confirmations and reminders, customer list with history, search bookings, create walk-in/phone bookings, reschedule, cancel, mark completed / no-show, edit customer details |
| Owner | Everything above, plus services & prices, staff accounts, opening hours, guests at a time, reports |

### Booking rules

- Every appointment is 60 minutes, starting on the hour, within opening hours (default 9 am – 10 pm, so the last start is 9 pm).
- Elara has **one treatment room with two beds**, so each hour can hold at most **2** bookings (Settings → *Guests at the same time*).
- Double-booking is prevented **in the database**: `assign_room()` locks the hour, checks capacity and gives the booking a bed (stored in the `room` column). A unique index on `(start_at, room)` backs it up. If two people grab the last slot at once, one succeeds and the other is asked to pick another time.
- A phone number can hold at most 3 upcoming online bookings (simple spam guard; staff are exempt).
- Cancelled bookings free the slot and can't be reopened.
- Payment is taken at the spa (no online payments in v1).

## Setup

1. **Create a Supabase project** at [supabase.com](https://supabase.com).
2. **Create the database:** open *SQL Editor* and run each file in [`supabase/migrations/`](supabase/migrations/) in order (`0001_init.sql`, `0002_feedback_contact.sql`, `0003_ghana_single_room.sql`, `0004_arrival_checkin_status.sql`, `0005_owner_details.sql`, `0006_ho_mirage_address.sql`, `0007_launch_features.sql`, `0008_booking_terms.sql`, `0009_packages_location.sql`, `0010_therapists.sql`, `0011_treatment_expect.sql`, `0012_walkins_search_switch_off.sql`, then `0013_phone_limit_digits.sql`).
3. **Turn off public sign-ups:** *Authentication → Sign In / Providers → Email* → disable "Allow new users to sign up". Staff accounts are created by the owner from the dashboard.
4. **Environment:** copy `.env.example` to `.env.local` and fill in the keys from *Project Settings → API*.
5. **Install & create the owner account:**
   ```bash
   npm install
   npm run create-owner -- owner@example.com "a-strong-password" "Owner Name"
   ```
6. **Run it:** `npm run dev` → <http://localhost:3000> (site) and <http://localhost:3000/login> (staff).
7. As the owner, open **Settings** and fill in phone, address and opening hours.

### Confirmation emails (optional)

Set `RESEND_API_KEY` and `EMAIL_FROM` (a sender on a domain verified in [Resend](https://resend.com)). Without them, bookings still work and guests see the confirmation page.

### Deploying to Vercel

Import the repo, add the same environment variables, deploy. Then in Supabase *Authentication → URL Configuration*, set the Site URL to your Vercel URL.

Link previews and the sitemap use the Vercel address automatically. If the site gets its own domain, set `NEXT_PUBLIC_SITE_URL` to it (for example `https://elaraspa.com`) and redeploy.

## Photos

`public/images/` mixes the owner's own photos with free-licence stock from Pexels ([licence](https://www.pexels.com/license/): commercial use allowed, no credit required, and don't imply the people pictured endorse the spa):

| File | Source |
| --- | --- |
| `massage-hero.jpg` | [Pexels 19641831](https://www.pexels.com/photo/woman-lying-down-with-eyes-closed-at-massage-19641831/) |
| `nail-care.jpg` | [Pexels 3997383](https://www.pexels.com/photo/person-in-black-gloves-massaging-fingers-3997383/) |
| `facial-glow.jpg` | [Pexels 36436443](https://www.pexels.com/photo/relaxing-facial-treatment-session-in-abuja-36436443/) |
| `candles-towels.jpg` | [Pexels 1926811](https://www.pexels.com/photo/lighted-candles-on-white-candle-holder-1926811/) |
| `client-smile.jpg` | [Pexels 11896237](https://www.pexels.com/photo/photo-of-a-topless-woman-lying-while-her-eyes-are-closed-11896237/) |

These were found online (mostly Pinterest) in November 2026. Their source and licence aren't confirmed, so swap them for free-licence photos when possible: `deep-tissue.jpg`, `swedish-massage.jpg`, `sauna.jpg`, `sauna-relax.jpg`, `chair-massage.jpg`, `aromatherapy.jpg`, `manicure.jpg`, `couple-breakfast.jpg`, `breakfast-in-bed.jpg`.

Everything else there is the owner's. Give a replacement photo a new file name, because the image cache keeps serving the old picture under the same name.

## Project layout

```
supabase/migrations/   database schema, RLS policies, booking functions
src/proxy.ts           refreshes staff sessions, guards /dashboard
src/lib/               Supabase clients, auth helpers, server actions, time/money formatting
src/components/        booking flow (shared by guests and staff), UI bits
src/app/(site)/        public website: home, /book, /book/[reference]
src/app/login/         staff sign-in
src/app/dashboard/     schedule, bookings, reports, services, staff, settings
```

Defaults that are easy to change: timezone `Africa/Accra` and currency `GHS` (Ghana cedis) live in the `spa_settings` table.
