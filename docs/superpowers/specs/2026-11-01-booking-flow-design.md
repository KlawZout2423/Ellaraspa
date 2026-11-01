# Elara booking flow: guided screens, call option and terms

Date: 2026-11-01. Status: draft for approval. Size: a project (booking screens, a new Terms page, one small database addition).

## Why this exists

The owner looked at the live site and sent feedback as a voice note, relayed by Eugene (the developer). The thread running through it: make booking effortless, and make it obvious that Elara is a professional spa. The five asks:

1. Show days as **Today**, then **Other days**, so a guest can tap Today and see the free times straight away instead of hunting for a date.
2. Offer the spa's phone number on the booking page **as a button** that starts a call, so a guest can either book alone or call for help.
3. After a guest picks a treatment, **move on to the next step** instead of making them scroll. More treatments will be added over time.
4. Add **Terms & Conditions** with a tick-box before booking. Reason: massage is sometimes mistaken for something improper and therapists may receive advances. Stated rules: booked sessions are not refundable but can be rebooked, plus whatever else a spa normally has.
5. The owner doubted asking for a **full name**.

Eugene added a look-and-feel steer: colour, type and motion must be harmonious, smooth and joyful, and match the rest of the site.

## Goals

- A guest books in three screens, one at a time, with no scrolling to find the next step.
- Today's free times are one tap away.
- A guest who would rather talk can start a call with one tap from any screen.
- Every online booking carries a record that the guest agreed to the terms (which version, and when), so the spa has evidence if there is ever a dispute.
- The flow looks and moves like the rest of Elara: same colours, same two fonts, same shapes, same calm motion.

## Non-goals

- Taking payments or deposits online (see "Open for the owner").
- Changing the layout of the dashboard's New booking form, which staff use for walk-ins and phone bookings.
- Per-treatment photo upload. Photos keep being picked from the treatment's name.
- Grouping treatments into categories. A long list simply scrolls on screen 1.
- SMS or OTP checks on phone numbers, therapist choice, editable terms in the dashboard.

## Anti-goals (a failure even if it technically works)

- A guest blocked from booking by the tick-box misbehaving on a small phone, or tricked by it (it starts unticked, and the rules are shown, not hidden behind a link).
- A flow that traps people: the phone's Back button must step back one screen without losing choices.
- The call option hiding behind a menu or being a second-class link.
- Any new colour or font, or movement that cannot be switched off for people who prefer reduced motion.
- Presenting policy the owner has not decided (deposits, notice periods) as settled.

## How it works today (what this touches)

- `/book` shows a dark hero ("Book your treatment") then `BookingFlow` (client component, `src/components/booking-flow.tsx`): four stacked steps and a sticky summary card. After a treatment or time is picked it auto-scrolls on small screens. Quick day chips (14 days) plus a date input sit in step 2; times are step 3.
- The same component serves staff at `/dashboard/bookings/new` (`mode="staff"`), where it takes `initialDate` and `initialStart` from the dashboard.
- Booking: `createPublicBooking` (`src/lib/booking-actions.ts`, `"use server"`) validates with zod and calls the Supabase function `create_booking` as the anonymous role. The database re-validates and limits a phone number to 3 upcoming public bookings.
- Times come from `getAvailability(date)`, which returns only future slots and does not depend on the treatment (every treatment is 60 minutes; capacity is per hour from Settings).
- The home page's Book buttons link to `/book?service=<id>`. `tests/routes.test.mjs` asserts that link, so it must keep working.
- Guests are identified by phone number (`phoneKey` in `src/lib/customers.ts`). The name is only a label. Nothing needs a surname: the rule is 2 to 100 characters.
- Prices of 0 show as "Ask for price". The owner has not supplied prices yet. Mockups used sample prices only.
- After booking, `/book/[reference]` shows the confirmation, a timeline, and a change or cancel request form that staff handle.
- Settings holds `phone` and `phone_alt` (labelled "Phone" and "Second phone"), timezone, `max_days_ahead` and hours.

## Constraints

- Next.js 16.4.3 with Cache Components, React 19.3, Tailwind 4, Supabase. `AGENTS.md` says this Next.js differs from older versions: read `node_modules/next/dist/docs/` before writing code. Relevant: `01-app/02-guides/single-page-applications.md` (native `history.pushState` integrates with the router).
- "Today" must stay computed per request. It is today because `Flow` awaits `searchParams` under Suspense. If the page ever became cacheable, "Today" would go stale.
- Database changes are applied by hand in the Supabase SQL editor, before the code that needs them goes live. Migration 0007 was still pending on the live database as of 2026-10-30; check before assuming.
- Tests: `npm test` runs `node --experimental-strip-types` over `tests/*.test.mjs`. They import real modules from `src/lib/*.ts`, so any logic to be tested must live there with relative imports (no `@/` alias, no `server-only`). The current validation test re-creates the booking schema instead of importing it.
- Reduced motion: motion CSS only runs when `html[data-motion]` is set.
- Opening hours, capacity and phone numbers come from Settings, not constants.

## Approaches considered

1. **Tweak the current page**: add Today / Other days, a call card and a tick-box to the long page. Small, but it stays a scroll, and on phones the picture would sit at the bottom.
2. **One screen at a time on `/book`** (chosen). Matches the mockups. Picking a treatment or time moves on; Back steps back; the staff form is untouched.
3. **A separate route per step.** Cleanest URLs and Back, but a page load per step, choices carried in the address, and much more to build for three screens.

Chosen: 2, because it is the only one that gives the no-scrolling feel without tricks, and the picture strip has a natural home.

## The design

Visual reference: the last mockup, `.superpowers/brainstorm/1380-1793553345/content/booking-flow-v5.html` (local, not committed; its photos are served by the mockup server). Prices in it are samples.

### Flow

Three screens inside `/book`, held in client state: **1 Treatment, 2 Day & time, 3 Details**. A progress bar sits at the top; finished steps in it are tappable to go back. Each forward move adds a browser history entry so Back steps back a screen. Choices are kept when going back. Refreshing the page restarts the flow; nothing is saved on the device. Because availability does not depend on the treatment, changing the treatment keeps the chosen day and time.

- `/book` opens on screen 1. `/book?service=<id>` with a valid, bookable id opens on screen 2 with that treatment chosen. An unknown id opens screen 1.
- Each screen has one heading, which is the page's single `h1`. The dark "Book your treatment" hero and the "Four quick steps" line are removed. The page title stays "Book an appointment".
- Moving between screens: the new screen rises in with the site's existing `rise-in` style, focus moves to its heading, and a polite live region announces "Step 2 of 3".

### Screen 1: Treatment

- Call card (see "Calling"), then a divider "or book it yourself", then the heading "Choose your *treatment*".
- Treatment cards: photo thumbnail (existing `serviceImage`), name, flyer line, price via `formatPrice`. Tapping one chooses it and moves to screen 2. No banner image on this screen.
- A treatment that is only a placeholder (`isPlaceholderService`, id starts `owner-`) cannot be booked online. Tapping it shows "Online booking for this treatment opens soon" with the call buttons, and does not advance.

### Screen 2: Day & time

- A slim picture strip (about 90px): the chosen treatment's photo with its name, minutes and price, and a **Change** link back to screen 1.
- Heading "When would you *like* to come?".
- Two large buttons: **Today** (with the date) and **Other days**. Today is selected on arrival and its free times load at once.
- **Other days** opens a strip of the days after today (Tomorrow first, then weekday and date, up to 14 days or `max_days_ahead` if that is smaller) plus an "Or pick a date on the calendar" link for anything up to `max_days_ahead`. Choosing a day loads that day's times. Choosing Today again returns to today's times.
- If today has no free times left, Other days opens by itself with Tomorrow selected, and a line says there are no more times today.
- Times: free slots only, in a three-column grid. Tapping one chooses it and moves to screen 3. The existing 60-second quiet refresh stays; a chosen time that disappears is cleared.
- "Need help? Call us" pill at the bottom.

### Screen 3: Details

- The strip again, now with the day and time, and **Change** back to screen 2.
- Heading "Nearly *done*".
- **Your name** (hint: "First name is fine"; 2 to 100 characters) and **Phone number**. Email and notes (both optional) sit in a collapsed "Email and notes (optional)" row that opens on tap, and opens by itself if they already contain text.
- House rules box titled "Before you book", with three short rules (see the appendix), and a link "Read the full Terms & Conditions" that opens `/terms` in a new tab so nothing is lost.
- A checkbox, unticked by default: "I have read and agree to the Terms & Conditions".
- The existing line "Payment is taken at the spa after your treatment" stays near the button.
- **Confirm booking** looks disabled until the name, phone and tick-box are all valid. A short line under it says what is missing ("Tick the box to continue"), so the state is explained and not only greyed.
- If the slot has just been taken, return to screen 2 with the message and refreshed times (as `slotTaken` does today). If the treatment is no longer available (`SERVICE_UNAVAILABLE`), return to screen 1 with the message. On success, go to `/book/[reference]` as now.

### Calling

- Screen 1: a dark green card, "Prefer to book by phone?" / "Call us and we'll book it for you." with the main phone and the second phone as buttons (`tel:` links via `telHref`). The numbers are printed on the buttons so a guest on a laptop can still read them. Show only the numbers that are set; hide the card if none are.
- Screens 2 and 3: an outlined pill, "Need help? Call us" with the main phone (Settings "Phone").
- Buttons, not plain links: pill shape, clear tap target (at least 44px high).

### Terms and the record of agreement

- New page `/terms`, same style as `/privacy`, with the text in the appendix, a "last updated" date and a version string. Link it in the site footer next to Privacy, and add it to the sitemap.
- Terms text lives in code (`src/lib/terms.ts`): `TERMS_VERSION`, `HOUSE_RULES` (the three short rules) and the full sections. The booking screen and `/terms` read the same source, so they cannot disagree. Changing the wording means bumping the version.
- Record: migration `0008_booking_terms.sql` adds `bookings.terms_accepted_at timestamptz` and `bookings.terms_version text`, and replaces `create_booking` with a version that takes the terms version. For anonymous (public) callers the function **rejects** a missing version with `TERMS_REQUIRED`; staff bookings may omit it. Drop the old six-argument function so the two do not coexist, and grant execute on the new one to `anon` and `authenticated`. Safe to run twice.
- The server action requires `acceptedTerms: true` for public bookings and passes `TERMS_VERSION`. Add `TERMS_REQUIRED` to the friendly error list.
- The dashboard booking page shows "Agreed to terms (version, date)" for online bookings, so the record is usable. Older bookings show nothing.
- Staff phone bookings do not need the tick-box.

### Name

Label "Your name" with the hint above. Error text "Please enter your name." Staff form and the dashboard's edit form say "Name". The database rule is unchanged. Greetings, WhatsApp text and emails already work with a first name only.

### Look and feel

Only existing tokens: forest green to choose and confirm; gold to highlight and call; cream for the page and the house rules; deep green for text and the call card. Cormorant Garamond for headings and treatment names with one gold italic word per heading (as on the home page); Montserrat for times, buttons and details. Same radii as the site (cards `rounded-2xl`, day buttons `rounded-xl`, times and fields `rounded-lg`, pill buttons). Motion reuses `rise-in`, `pop`, `value-in`, `stagger` and `ease-soft`: screens rise in, picks pop, times glide in one by one, all gated by `html[data-motion]`. Text no smaller than the site's `text-xs` (13px). Day numbers use the site's lining numerals.

### Desktop layout (added 2026-11-01, approved by "go with the drawn one")

From the `lg` breakpoint (1024px) up the page becomes a split screen inside a wider container (`max-w-6xl`): a tall photo panel on the left (about 22rem) and the steps on the right. Phones keep everything above unchanged.

- Left panel (desktop only): the chosen treatment's photo with a dark gradient. Before a treatment is chosen it shows a general spa photo and the line "Your well-being is our priority". After: eyebrow "Your treatment", the name, "60 minutes", price, a Change button, then rows for Day and Time ("-" until chosen). The call card (both numbers) sits at the bottom the whole way through.
- Because the panel carries the picture, summary and call buttons, the mobile-only pieces (picture strip, call card on screen 1, "Need help?" pill) are hidden on desktop.
- Right pane: progress, heading and content with more room: treatments in two columns, times in five, name and phone side by side.
- Same logic, state and copy as the phone version; only layout changes.

### Staff form

Unchanged layout: one page, no picture strip, no call card, no tick-box. Slot loading is shared with the public screens through one extracted hook or module so it is not written twice. Only the name label changes.

### Confirmation page

Wording follows the policy: the section "Need to change or cancel?" becomes "Need to rebook?", leading with "Ask to change the time", with the line "Booked sessions can be rebooked but are not refundable." The cancel request stays available.

## Code touched

New: `src/lib/terms.ts`, a `/terms` page, `supabase/migrations/0008_booking_terms.sql`, a shared `src/lib/booking-rules.ts` (the zod schema, imported by the server action and by tests), pure helpers for day options and "should Other days open by itself", and tests for them.
Changed: `src/components/booking-flow.tsx` (split into the public screens and the staff form with a shared hook), `src/app/(site)/book/page.tsx` (pass the phones, drop the hero), `src/lib/booking-actions.ts`, `src/lib/format.ts`, the site layout footer, `src/app/sitemap.ts`, `/book/[reference]` copy, the dashboard booking page, `tests/routes.test.mjs`, `tests/validation.test.mjs` (import the real schema).

## Testing and rollout

- Pure logic first, with tests: day options and labels, the "no times today" rule, the booking schema (terms required for public, name rule), terms constants.
- Check the migration on a throwaway Postgres before it touches the live database (as was done for 0007).
- Manual check on a phone-sized window: both entry points (`/book` and `/book?service=`), Back at each step, a taken slot, no-times-today, reduced motion, tick-box gating, call buttons, the staff form, the confirmation page.
- Order: confirm 0007 has run, run 0008, deploy, smoke test one real booking. If the code goes live before 0008, online booking fails until it runs.

## Open for the owner

- **Deposit.** Today nobody pays online; payment is at the spa after the treatment, so "not refundable" has nothing to refund. Eugene did not know the owner's intent (2026-11-01), so the design assumes **no deposit for now**. The wording below stays true either way. If the owner later wants deposits, that is its own project (online payment, and a clause saying what happens to an advance payment).

## Calls made without the owner (for review)

- Staff form keeps its one-page layout and skips the tick-box.
- Slim strip on screens 2 and 3 only; no picture on screen 1.
- Agreement is recorded with version and time, and the database enforces it for public bookings.
- Terms live in code with a version, not in the dashboard.
- The draft wording in the appendix goes beyond the owner's two rules (conduct, rebooking): arriving on time, health, respect, photos, belongings, age 18+, changes to the terms. No notice period for rebooking is stated, because none was given.
- "Other days" opens by itself when today is full.
- Confirmation page wording changes to match the rebook policy.
- Both numbers on screen 1, the main number on the screen 2 and 3 pills.
- Headings "Choose your treatment", "When would you like to come?" and "Nearly done", each with one gold italic word.

## Left to the builder

Exact copy polish, how phone numbers are displayed (Settings stores `0248502367`, the mockups show `024 850 2367`; stay consistent with the header and footer), animation timings, how history entries are written (verify against the Next.js docs above), file layout under `src/components/`, the shape of the shared hook, and test details.

## Appendix: draft terms wording (for the owner to approve; not legal advice, worth a lawyer's look)

**House rules, shown on the booking screen**
1. Elara offers professional, therapeutic treatments only. Inappropriate behaviour towards our therapists ends the session at once.
2. Booked sessions are not refundable, but can be rebooked.
3. Please arrive on time. Late arrivals may get a shorter session.

**Terms & Conditions page** (version `2026-11-01`)
1. *Professional treatments only.* Elara Spa & Wellness Center offers professional, therapeutic treatments. We do not offer, and will not accept requests for, sexual services of any kind. Any sexual advance, inappropriate request, comment or touching towards our therapists or staff will end the session at once, with no refund and no rebooking. We may refuse future bookings, and serious cases may be reported to the police.
2. *Bookings, payment and refunds.* A booking reserves a day, time and treatment for you. Payment is made at the spa after your treatment. Booked sessions are not refundable. If you cannot come, please tell us as early as you can and we will rebook you for another time.
3. *Arriving on time.* Please arrive a few minutes early. If you are late we will do our best to give you your full session, but we may have to shorten it so the next guest is not kept waiting.
4. *Your health.* Please tell us about any allergies, injuries, skin conditions, pregnancy or medical conditions before your treatment. We may adjust or decline a treatment if it is not safe for you. Our treatments are for relaxation and wellbeing and are not medical treatment.
5. *Respect.* We may refuse or end a session for abusive, threatening or disruptive behaviour, or if a guest arrives under the influence of alcohol or drugs.
6. *Photos and recording.* Please do not take photos or record video of staff, other guests or the treatment room.
7. *Belongings.* Please keep your valuables with you. We cannot take responsibility for items left at the spa.
8. *Age.* Guests must be 18 or over.
9. *Your details.* We use your details as set out in our Privacy notice. When you book online we record that you agreed to these terms, with the date and the version.
10. *Changes to these terms.* We may update these terms. The version in force when you book applies to that booking.

Contact: the spa's phone numbers and address, from Settings.
