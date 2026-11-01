# Elara Booking Flow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the long public booking page with three guided screens (Treatment, Day & time, Details), add a call-to-book option, Terms & Conditions with a recorded agreement, and a simpler name field.

**Architecture:** New pure logic lives in `src/lib/*.ts` (testable with `npm test`). A shared availability hook feeds both the public wizard (`src/components/booking/`) and the untouched-layout staff form. The agreement is stored on the booking by an updated Supabase function, enforced for public callers.

**Tech Stack:** Next.js 16.4.3 (App Router, Cache Components), React 19.3, Tailwind 4, Supabase, zod 4, `node:test`.

**Spec:** `docs/superpowers/specs/2026-11-01-booking-flow-design.md` (executors read it; the visual reference is the local mockup `.superpowers/brainstorm/1380-1793553345/content/booking-flow-v5.html`).

## Global Constraints

- Work on branch `feat/booking-flow`, not `main`. Commit steps run only after Eugene has approved execution.
- `AGENTS.md`: this Next.js differs from older versions. Read `node_modules/next/dist/docs/01-app/02-guides/single-page-applications.md` (history) before Task 9.
- Testable logic goes in `src/lib/*.ts` with relative imports only (no `@/`, no `server-only`); tests import it directly (`node --experimental-strip-types`).
- `"use server"` files may only export async functions (types are fine). Schemas live in `src/lib/booking-rules.ts`.
- "Today" stays computed per request (the page awaits `searchParams` under Suspense). Do not make `/book` cacheable.
- No new colours or fonts. Cormorant Garamond headings with one gold italic word (`text-gold-600 italic`), Montserrat for the rest, existing motion classes only, all gated by `html[data-motion]`. Body text no smaller than `text-xs` (13px); tap targets at least 44px.
- Copy, verbatim: headings "Choose your *treatment*", "When would you *like* to come?", "Nearly *done*"; call card "Prefer to book by phone?" / "Call us and we'll book it for you."; pill "Need help? Call us"; checkbox "I have read and agree to the Terms & Conditions"; name label "Your name" with hint "First name is fine".
- The `/book?service=<id>` link contract (asserted in `tests/routes.test.mjs`) must keep working.
- Database changes are applied by Eugene in the Supabase SQL editor before the code that needs them goes live. No local Postgres exists on this machine.

## Review Focus

- `/book?service=owner-massage` (a placeholder service) must open on screen 1, not screen 2. Pinned in Task 6.
- Today with zero free times (empty list, or every slot `remaining: 0`) must be detected so "Other days" opens by itself. Pinned in Task 5.
- A public booking submitted without the tick-box, straight to the server action, must be rejected; the database rejects it too. Pinned in Tasks 2, 3.
- A one-letter name is refused with a clear message; a first name alone is accepted. Pinned in Task 2.
- `max_days_ahead` smaller than 14 must show fewer days, never days beyond the limit. Pinned in Task 5.

---

### Task 1: Terms content

**Files:**
- Create: `src/lib/terms.ts`, `tests/terms.test.mjs`

**Interfaces:**
- Produces: `TERMS_VERSION: string`, `TERMS_UPDATED: string`, `HOUSE_RULES: readonly string[]`, `type TermsSection = { title: string; body: string }`, `TERMS_SECTIONS: readonly TermsSection[]`.

- [ ] **Step 1: Write the failing test** in `tests/terms.test.mjs`:

```js
import test from "node:test";
import assert from "node:assert/strict";
import { HOUSE_RULES, TERMS_SECTIONS, TERMS_VERSION } from "../src/lib/terms.ts";

test("terms version is a date string", () => assert.match(TERMS_VERSION, /^\d{4}-\d{2}-\d{2}$/));

test("three house rules, conduct first", () => {
  assert.equal(HOUSE_RULES.length, 3);
  assert.equal(
    HOUSE_RULES[0],
    "Elara offers professional, therapeutic treatments only. Inappropriate behaviour towards our therapists ends the session at once.",
  );
  assert.equal(HOUSE_RULES[1], "Booked sessions are not refundable, but can be rebooked.");
});

test("ten full sections carry the owner's two rules", () => {
  assert.equal(TERMS_SECTIONS.length, 10);
  assert.match(TERMS_SECTIONS[0].body, /sexual services/);
  assert.match(TERMS_SECTIONS[1].body, /not refundable/);
  assert.ok(TERMS_SECTIONS.every((s) => s.title.trim() && s.body.trim()));
});
```

- [ ] **Step 2: Run** `npm test -- --test-name-pattern="terms|house rules"` (or `node --experimental-strip-types --test tests/terms.test.mjs`). Expected: FAIL, module not found.
- [ ] **Step 3: Create `src/lib/terms.ts`** with the exports above. `TERMS_VERSION = "2026-11-01"`, `TERMS_UPDATED = "1 November 2026"`. Copy the three house rules and the ten sections verbatim from the spec's appendix (titles are the italic lead-ins, e.g. "Professional treatments only").
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `git add src/lib/terms.ts tests/terms.test.mjs && git commit -m "feat: add terms and house rules content"`

### Task 2: Booking rules and error text

**Files:**
- Create: `src/lib/booking-rules.ts`, `tests/booking-rules.test.mjs`
- Modify: `src/lib/format.ts` (ERRORS map), `tests/format.test.mjs`, `tests/validation.test.mjs`

**Interfaces:**
- Produces: `bookingSchema` (zod object: `serviceId` uuid, `startAt` ISO datetime, `name` trimmed 2 to 100, `phone` regex `/^\+?[0-9 ()-]{7,20}$/`, `email` empty or email, `notes` max 500), `publicBookingSchema = bookingSchema.extend({ acceptedTerms: z.literal(true) })`, `type BookingInput = z.input<typeof bookingSchema>`, `type PublicBookingInput = z.input<typeof publicBookingSchema>`. Messages are those in the current `booking-actions.ts`, except name: `"Please enter your name."`, and acceptedTerms: `"Please agree to the Terms & Conditions to continue."`.
- Produces: `friendlyError({ message: "TERMS_REQUIRED" })` returns `"Please agree to the Terms & Conditions to continue."`.

- [ ] **Step 1: Write failing tests.** `tests/booking-rules.test.mjs`:

```js
import test from "node:test";
import assert from "node:assert/strict";
import { bookingSchema, publicBookingSchema } from "../src/lib/booking-rules.ts";

const base = {
  serviceId: "29f47a86-5de0-4952-9705-f565beda6cb1",
  startAt: "2026-11-02T10:00:00.000Z",
  name: "Ama",
  phone: "+233 24 850 2367",
  email: "",
  notes: "",
};

test("a first name alone is accepted", () => assert.ok(bookingSchema.safeParse(base).success));

test("a one-letter name is refused with a clear message", () => {
  const r = bookingSchema.safeParse({ ...base, name: "A" });
  assert.equal(r.success, false);
  assert.equal(r.error.issues[0].message, "Please enter your name.");
});

test("public bookings need the terms tick", () => {
  const msg = "Please agree to the Terms & Conditions to continue.";
  for (const extra of [{}, { acceptedTerms: false }]) {
    const r = publicBookingSchema.safeParse({ ...base, ...extra });
    assert.equal(r.success, false);
    assert.ok(r.error.issues.some((i) => i.message === msg));
  }
  assert.ok(publicBookingSchema.safeParse({ ...base, acceptedTerms: true }).success);
});
```

  In `tests/format.test.mjs` add: `friendlyError({ message: "TERMS_REQUIRED" })` equals the message above. In `tests/validation.test.mjs` delete the local `bookingSchema` definition, import the real one from `../src/lib/booking-rules.ts`, and change any assertion expecting "full name" to "Please enter your name.".
- [ ] **Step 2: Run** `npm test`. Expected: FAIL (module missing, error code missing).
- [ ] **Step 3: Implement** `src/lib/booking-rules.ts` (move the schema out of `booking-actions.ts`; zod 4 API as used there) and add `TERMS_REQUIRED` to `ERRORS` in `src/lib/format.ts`.
- [ ] **Step 4: Run** `npm test`. Expected: all PASS.
- [ ] **Step 5: Commit** `git add src/lib tests && git commit -m "feat: shared booking rules with terms tick and first-name rule"`

### Task 3: Database migration 0008

**Files:**
- Create: `supabase/migrations/0008_booking_terms.sql`, `tests/migrations.test.mjs`
- Modify: `supabase/migrations/run_all_remaining.sql` only if it already lists 0007 (append 0008 the same way).

**Interfaces:**
- Produces: `bookings.terms_accepted_at timestamptz`, `bookings.terms_version text`; `public.create_booking(p_service_id uuid, p_start_at timestamptz, p_customer_name text, p_customer_phone text, p_customer_email text default null, p_notes text default null, p_terms_version text default null) returns jsonb`.

- [ ] **Step 1: Write failing test** `tests/migrations.test.mjs`: read the 0008 file and assert it contains each of: `add column if not exists terms_accepted_at`, `add column if not exists terms_version`, `drop function if exists public.create_booking(uuid, timestamptz, text, text, text, text)`, `TERMS_REQUIRED`, and `grant execute on function public.create_booking(uuid, timestamptz, text, text, text, text, text) to anon, authenticated`.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL (file missing).
- [ ] **Step 3: Write the migration.** Header comment as in 0007 ("Run in the Supabase SQL editor after 0007. Safe to run twice."). Add the two columns. Drop the six-argument function, then `create or replace` the seven-argument one: body identical to `create_booking` in `0001_init.sql` lines 240 to 304, plus (a) `v_terms text := nullif(trim(coalesce(p_terms_version, '')), '')`, (b) right after the service check: `if not v_staff and v_terms is null then raise exception 'TERMS_REQUIRED'; end if;`, (c) the insert also sets `terms_version = v_terms` and `terms_accepted_at = case when v_terms is not null then now() end`. Then the grant above.
- [ ] **Step 4: Run** `npm test`. Expected: PASS. State plainly in the task report that the SQL itself is unexecuted (no local Postgres); it is checked by review and by Eugene's first run in Supabase.
- [ ] **Step 5: Commit** `git add supabase tests/migrations.test.mjs && git commit -m "feat: record terms agreement on bookings (migration 0008)"`

### Task 4: Server action uses the rules and the terms

**Files:**
- Modify: `src/lib/booking-actions.ts`, `tests/routes.test.mjs` (add a contract test)

**Interfaces:**
- Consumes: `bookingSchema`, `publicBookingSchema`, `BookingInput`, `PublicBookingInput` (Task 2); `TERMS_VERSION` (Task 1).
- Produces: `createPublicBooking(input: PublicBookingInput): Promise<BookingResult>` (validates with `publicBookingSchema`, passes `p_terms_version: TERMS_VERSION`); `createStaffBooking(input: BookingInput)` (validates with `bookingSchema`, passes `p_terms_version: null`). `BookingResult` unchanged.

- [ ] **Step 1: Write failing contract test** in `tests/routes.test.mjs` (same string style as its neighbours): `booking-actions.ts` includes `publicBookingSchema`, `p_terms_version: TERMS_VERSION`, and no longer contains `z.object(`.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.** Remove the inline schema and local `BookingInput` export. `create(input, asStaff)` selects the schema by `asStaff`; the placeholder-service check stays first. Re-export types if `booking-flow.tsx` imports them.
- [ ] **Step 4: Run** `npm test` and `npx tsc --noEmit`. Expected: PASS, no type errors (the client files are fixed in Tasks 8 and 9, so expect errors only there; if so, proceed and re-check at Task 9).
- [ ] **Step 5: Commit** `git commit -am "feat: public bookings require the terms agreement"`

### Task 5: Day options and free-time check

**Files:**
- Create: `src/lib/booking-days.ts`, `tests/booking-days.test.mjs`

**Interfaces:**
- Consumes: `formatDate` from `./time`, `addDays` from `./time`, `Slot` from `./types`.
- Produces: `type DayOption = { date: string; weekday: string; day: string; month: string }`; `dayOptions(today: string, maxDaysAhead: number, timeZone: string, count?: number): DayOption[]` (tomorrow onward, at most `min(count = 14, maxDaysAhead)` entries; the first has `weekday: "Tomorrow"`, the others the short weekday); `hasFreeTimes(slots: readonly Slot[] | null): boolean`.

- [ ] **Step 1: Write failing tests:**

```js
import test from "node:test";
import assert from "node:assert/strict";
import { dayOptions, hasFreeTimes } from "../src/lib/booking-days.ts";

const TZ = "Africa/Accra";

test("days start tomorrow, labelled Tomorrow then weekdays", () => {
  const days = dayOptions("2026-11-01", 60, TZ);
  assert.equal(days.length, 14);
  assert.deepEqual(days[0], { date: "2026-11-02", weekday: "Tomorrow", day: "2", month: "Nov" });
  assert.deepEqual(days[1], { date: "2026-11-03", weekday: "Tue", day: "3", month: "Nov" });
});

test("never offers days beyond max_days_ahead", () => {
  assert.equal(dayOptions("2026-11-01", 3, TZ).length, 3);
  assert.deepEqual(dayOptions("2026-11-01", 0, TZ), []);
});

test("hasFreeTimes is false for no list, empty list, or all full", () => {
  assert.equal(hasFreeTimes(null), false);
  assert.equal(hasFreeTimes([]), false);
  assert.equal(hasFreeTimes([{ start: "2026-11-01T18:00:00.000Z", remaining: 0 }]), false);
  assert.equal(hasFreeTimes([{ start: "2026-11-01T18:00:00.000Z", remaining: 2 }]), true);
});
```

- [ ] **Step 2: Run** `node --experimental-strip-types --test tests/booking-days.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement** both functions. `formatDate(date, tz, "short")` yields weekday, day and month separated by spaces and possibly a comma; strip the comma and split, as `booking-flow.tsx` does today.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `git add src/lib/booking-days.ts tests/booking-days.test.mjs && git commit -m "feat: day options and free-time check"`

### Task 6: Step logic and confirm gating

**Files:**
- Create: `src/lib/booking-steps.ts`, `tests/booking-steps.test.mjs`

**Interfaces:**
- Consumes: `isPlaceholderService` from `./brand`.
- Produces: `type Step = 1 | 2 | 3`; `startingStep(serviceId: string, services: readonly { id: string }[]): 1 | 2` (2 only when the id is in the list and not a placeholder); `canConfirm(v: { name: string; phone: string; agreed: boolean }): boolean` (name trimmed at least 2 characters, phone at least 7 digits, agreed); `confirmHint(v): string` (first missing thing, in order: `"Add your name"`, `"Add your phone number"`, `"Tick the box to continue"`, else `""`).

- [ ] **Step 1: Write failing tests:**

```js
import test from "node:test";
import assert from "node:assert/strict";
import { canConfirm, confirmHint, startingStep } from "../src/lib/booking-steps.ts";

const services = [{ id: "a1" }, { id: "owner-massage" }];

test("starts on screen 2 only for a real, bookable treatment", () => {
  assert.equal(startingStep("a1", services), 2);
  assert.equal(startingStep("zzz", services), 1);
  assert.equal(startingStep("owner-massage", services), 1);
  assert.equal(startingStep("", services), 1);
});

test("confirm needs name, phone and the tick", () => {
  const ok = { name: "Ama", phone: "024 850 2367", agreed: true };
  assert.equal(canConfirm(ok), true);
  assert.equal(canConfirm({ ...ok, agreed: false }), false);
  assert.equal(canConfirm({ ...ok, name: "A" }), false);
  assert.equal(canConfirm({ ...ok, phone: "123" }), false);
});

test("the hint names what is missing, in order", () => {
  assert.equal(confirmHint({ name: "", phone: "", agreed: false }), "Add your name");
  assert.equal(confirmHint({ name: "Ama", phone: "", agreed: false }), "Add your phone number");
  assert.equal(confirmHint({ name: "Ama", phone: "0248502367", agreed: false }), "Tick the box to continue");
  assert.equal(confirmHint({ name: "Ama", phone: "0248502367", agreed: true }), "");
});
```

- [ ] **Step 2: Run** `node --experimental-strip-types --test tests/booking-steps.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement** the three functions and the `Step` type.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `git add src/lib/booking-steps.ts tests/booking-steps.test.mjs && git commit -m "feat: booking step and confirm rules"`

### Task 7: Terms page, footer link, sitemap

**Files:**
- Create: `src/app/(site)/terms/page.tsx`
- Modify: `src/app/(site)/layout.tsx` (footer), `src/app/sitemap.ts`, `tests/routes.test.mjs`

**Interfaces:**
- Consumes: `TERMS_SECTIONS`, `TERMS_VERSION`, `TERMS_UPDATED` (Task 1); `getSettings`, `telHref`.

- [ ] **Step 1: Write failing tests** in `tests/routes.test.mjs`: add `"src/app/(site)/terms/page.tsx"` to `REQUIRED_ROUTES`; a test that `src/app/sitemap.ts` contains `"/terms"` and `src/app/(site)/layout.tsx` contains `href="/terms"`.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.** `terms/page.tsx` mirrors `privacy/page.tsx`: metadata title "Terms & Conditions", `h1` "Terms & *Conditions*" (gold italic word), "Last updated {TERMS_UPDATED}", numbered sections from `TERMS_SECTIONS`, then a "Contact us" part reusing the privacy page's Suspense/Contact pattern. Footer: add "Terms" after "Privacy" separated by the same "·". Sitemap: add `"/terms"`.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `git add src tests && git commit -m "feat: terms and conditions page"`

### Task 8: Shared availability hook; staff form keeps its layout

**Files:**
- Create: `src/components/booking/use-availability.ts`
- Modify: `src/components/booking-flow.tsx`, `src/app/dashboard/bookings/new/page.tsx`

**Interfaces:**
- Produces: `useAvailability(date: string, initialStart?: string): { slots: Slot[] | null; openSlots: Slot[]; error: string; loading: boolean; startAt: string; setStartAt: React.Dispatch<React.SetStateAction<string>>; reload: () => void }`. Behaviour moved unchanged from `booking-flow.tsx` lines 37 to 93 and 120: load on date change, drop past slots, clear a chosen time that is no longer free, quiet refresh every 60 seconds while the tab is visible, ignore stale responses.
- Produces: `BookingFlow` becomes staff-only: remove the `mode` and `initialServiceId` props and every public-only branch (photos, descriptions, privacy line, `createPublicBooking`); it calls `createStaffBooking(input)` and routes to `/dashboard/bookings/${id}`. Label "Full name" becomes "Name". New-booking page stops passing `mode`.

- [ ] **Step 1: Create the hook** by extracting the logic above (use `useEffectEvent` as the file does today).
- [ ] **Step 2: Refactor `BookingFlow`** to use it; keep the four stacked steps, quick day chips, auto-scroll and sticky summary exactly as they are for staff.
- [ ] **Step 3: Verify** `npm run lint` and `npx tsc --noEmit` (remaining errors may only be the public page, fixed in Task 9). Start `npm run dev`, sign in as staff, open `/dashboard/bookings/new`: pick treatment, day, time, enter details, create a booking; open `/dashboard/bookings/new?date=<tomorrow>&start=<slot ISO>` and confirm the time is preselected.
- [ ] **Step 4: Commit** `git add src && git commit -m "refactor: share availability logic; staff form no longer carries public branches"`

### Task 9: Public booking screens

**Files:**
- Create: `src/components/booking/call-buttons.tsx`, `src/components/booking/treatment-strip.tsx`, `src/components/booking/booking-wizard.tsx`
- Modify: `src/app/(site)/book/page.tsx`

**Interfaces:**
- Consumes: `useAvailability` (Task 8), `dayOptions`, `hasFreeTimes` (Task 5), `startingStep`, `canConfirm`, `confirmHint`, `Step` (Task 6), `HOUSE_RULES` (Task 1), `createPublicBooking` (Task 4), `telHref`, `serviceImage`, `formatPrice`, `formatDate`, `formatTime`, `isPlaceholderService`.
- Produces: `CallCard({ phones }: { phones: string[] })` (null when empty); `HelpPill({ phone }: { phone?: string })` (null when empty); `TreatmentStrip({ service, currency, detail, changeLabel, onChange }: { service: Service; currency: string; detail: string; changeLabel: string; onChange: () => void })`; `BookingWizard(props: { services: Service[]; timezone: string; currency: string; today: string; maxDaysAhead: number; phones: string[]; initialServiceId?: string })`.

- [ ] **Step 1: Read** the Next.js docs named in Global Constraints and the spec sections "Flow", "Screen 1" to "Screen 3", "Calling", "Look and feel".
- [ ] **Step 2: Implement `call-buttons.tsx`.** `CallCard`: dark green card, gold-outlined pill `<a href={telHref(n)}>` per number with the number printed on it, at least 44px high. `HelpPill`: outlined forest pill, gold-100 icon chip, "Need help? Call us" and the number.
- [ ] **Step 3: Implement `treatment-strip.tsx`:** about 90px photo strip (`next/image`, `fill`, `serviceImage(service.name)`, dark gradient overlay), name in the display font, `detail` (for example "60 minutes" or "Today, 6:00 pm, 60 min"), price via `formatPrice`, and a Change button.
- [ ] **Step 4: Implement `booking-wizard.tsx`.**
  - State: `step`, `serviceId`, `dayMode: "today" | "other"`, `date`, form fields, `agreed`, submit error. `step` starts at `startingStep(initialServiceId ?? "", services)`; the matching service is preselected.
  - History: on mount `history.replaceState({ booking: step }, "")`; each forward move `history.pushState({ booking: next }, "")`; a `popstate` listener restores `event.state?.booking` (falling back to the starting step). Choices survive going back. The progress bar's finished segments are buttons that go back.
  - Screen change: new screen rises in with existing motion classes, focus moves to its heading (`tabIndex={-1}`), and a polite live region reads "Step N of 3".
  - Screen 1: `CallCard`, divider "or book it yourself", heading, treatment cards. Tapping a bookable treatment sets it and moves to step 2. Tapping a placeholder (`isPlaceholderService`) shows "Online booking for this treatment opens soon" with the call buttons and does not advance.
  - Screen 2: strip (Change goes to step 1, keeping day and time). Two large buttons, Today (with date) and Other days. Today selected on arrival. Other days reveals `dayOptions(...)` buttons plus a "pick a date on the calendar" `type="date"` input (`min` today, `max` `addDays(today, maxDaysAhead)`). When today's slots have loaded and `!hasFreeTimes(slots)`, switch to Other days with tomorrow selected and show "No more times today." Times grid shows `openSlots`; tapping one moves to step 3. `HelpPill` at the bottom.
  - Screen 3: strip with date and time (Change goes to step 2); heading; "Your name" (hint "First name is fine") and "Phone number"; collapsed "Email and notes (optional)" that opens on tap or when it holds text; house-rules box from `HOUSE_RULES`; link "Read the full Terms & Conditions" to `/terms` with `target="_blank" rel="noopener"`; unticked checkbox; the existing "Payment is taken at the spa after your treatment." line; Confirm button disabled unless `canConfirm`, with `confirmHint` shown beneath; `HelpPill`.
  - Submit: `createPublicBooking({ serviceId, startAt, name, phone, email, notes, acceptedTerms: true })`. On success `router.push(`/book/${reference}`)`. On `slotTaken`: back to step 2, `reload()`, show the error. On error text equal to the `SERVICE_UNAVAILABLE` message: back to step 1 with it.
- [ ] **Step 5: Wire `book/page.tsx`.** Remove the dark hero and the "Four quick steps" line; keep metadata title and the `Reveal` skeleton; in `Flow` render `BookingWizard` with `phones={[settings.phone, settings.phone_alt].filter(Boolean)}`.
- [ ] **Step 6: Verify** `npm run lint`, `npx tsc --noEmit`, `npm test`: all clean.
- [ ] **Step 7: Manual check** with `npm run dev` at 390px width (spec "Testing and rollout" list): `/book` and `/book?service=<real id>` and `/book?service=owner-massage`; Back at each step; Change links; Today and Other days; a day with no times; tick-box gating; both call buttons are `tel:` links; reduced motion on; one real booking completes and lands on `/book/[reference]`. Note: the booking itself needs migration 0008 applied to the database in use. If it is not, say so and test up to the Confirm press.
- [ ] **Step 8: Commit** `git add src && git commit -m "feat: guided public booking screens with call option and terms tick"`

### Task 10: Confirmation wording and the agreement on the dashboard

**Files:**
- Modify: `src/app/(site)/book/[reference]/page.tsx`, `src/app/dashboard/bookings/[id]/page.tsx`, `src/app/dashboard/bookings/[id]/booking-controls.tsx` (the edit form's "Full name" label becomes "Name"), `src/lib/types.ts`, `tests/routes.test.mjs`

**Interfaces:**
- Produces: `Booking` gains `terms_accepted_at?: string | null` and `terms_version?: string | null`.

- [ ] **Step 1: Write failing contract tests** (string style): the confirmation page contains `Need to rebook?` and `Booked sessions can be rebooked but are not refundable.`; the dashboard booking page contains `Agreed to terms`.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.** Confirmation page: section heading "Need to rebook?", the line above the request form, "Ask to change the time" stays first, "Ask to cancel" stays. Dashboard: when `booking.terms_version` is set, add an `Item` labelled "Agreed to terms" showing the version and `formatDate`/`formatTime` of `terms_accepted_at`; nothing for older bookings.
- [ ] **Step 4: Run** `npm test`, `npm run lint`, `npx tsc --noEmit`. Expected: all PASS.
- [ ] **Step 5: Commit** `git add src tests && git commit -m "feat: rebook wording and agreement record on the dashboard"`

### Task 11: Final verification and rollout notes

**Files:**
- Modify: `.gitignore` (add `.superpowers/`)

- [ ] **Step 1: Run** `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`. Expected: all pass. If the build needs Supabase environment values that are absent, report that instead of claiming a pass.
- [ ] **Step 2: Add `.superpowers/` to `.gitignore`** and confirm `git status` shows no mockup files.
- [ ] **Step 3: Report the rollout order to Eugene:** confirm 0007 has run on the live database; run 0008 in the Supabase SQL editor (check with `select column_name from information_schema.columns where table_name = 'bookings' and column_name like 'terms_%';` returning two rows); deploy; make one real test booking and confirm the dashboard shows "Agreed to terms". If the code goes live before 0008, online booking fails until it runs.
- [ ] **Step 4: Commit** `git add .gitignore && git commit -m "chore: ignore brainstorm mockups"`
