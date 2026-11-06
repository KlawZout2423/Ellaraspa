# Therapist Tracking and Monthly Bonus Counts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reception assigns a therapist to every session. Nobody is booked twice in one hour.
The owner sees who did what, and each therapist's monthly sessions and days against bonus
targets.

**Architecture:** One SQL migration adds:
- a `therapists` table
- three therapist columns on `bookings`
- a partial unique index, so a therapist can't be in two places in one hour
- a status trigger
- four `security definer` functions that make every therapist write go through checked rules
- an owner-only `bonus_targets` table

The dashboard calls these through server actions in the existing `src/app/dashboard/actions.ts`.
The monthly counting is a pure function in `src/lib/therapist-report.ts`.

**Tech Stack:** Next.js 16 (App Router, Cache Components), Supabase Postgres + PostgREST via
`@supabase/ssr`, zod, Tailwind, `node --test` with `--experimental-strip-types`.

**Spec:** `docs/superpowers/specs/2026-11-06-therapists-design.md`

## Global Constraints

- **Read the Next.js docs first.** Before writing Next.js code, read the relevant guide in
  `node_modules/next/dist/docs/` (`AGENTS.md`). Follow the patterns already in
  `src/app/dashboard`: `useActionState` forms, `useTransition` buttons, and `refresh()` after
  writes.
- **Work on a branch.** Use `feat/therapists`, never `main`. `main` auto-deploys to the live
  site. Don't push or merge until Task 8 says so.
- **The migration must be safe to run twice:** `if not exists`, `drop … if exists`,
  `create or replace`, `on conflict do nothing`.
- **Guests never see therapists.** Don't touch `get_public_booking`, `create_booking`,
  `src/lib/email.ts` or `src/lib/messages.ts`.
- **Every booking is one hour, starting on the hour.** "Same hour" means the same `start_at`.
- **Counted sessions:** only `status = 'completed'`. A day worked is a distinct spa-local date
  with at least one completed session. A month is a calendar month in `settings.timezone`.
- **Bonus targets** live only in `bonus_targets`, which only the owner can read. Never put them
  in `spa_settings`, which is public.
- **Error messages, exact copy, added to `ERRORS` in `src/lib/format.ts`:**

  | Code | Message |
  | --- | --- |
  | `THERAPIST_BUSY` | "That therapist already has a guest at this time." |
  | `THERAPIST_REQUIRED` | "Choose the therapist first." |
  | `THERAPIST_INACTIVE` | "That therapist has been switched off." |
  | `THERAPIST_LOCKED` | "Only the owner can change the therapist on a finished session." |
  | `THERAPIST_NAME_INVALID` | "Enter the therapist's name (2 to 100 characters)." |
  | `THERAPIST_SWITCHED_OFF` | "A therapist with that name has been switched off. Ask the owner to switch them back on." |
  | `CHECKIN_NOT_ALLOWED` | "Only confirmed bookings can be checked in." |
  | `SESSION_LOCKED` | "Only the owner can reopen a finished session." |
  | `therapists_name_uniq` | "There's already a therapist with that name." |

## Review Focus

1. **Two receptionists, same therapist, same hour, same moment.** The second save gets "That
   therapist already has a guest at this time.", never a raw database error. Task 1 asserts the
   `unique_violation` → `THERAPIST_BUSY` mapping. Task 3 asserts the message.
2. **Rescheduling into an hour where the therapist is busy.** The move succeeds, the therapist
   is cleared, and reception is told to choose another. Task 1 asserts that
   `reschedule_booking` returns `boolean`. Task 3 owns the message.
3. **Renaming a therapist to an existing name in different capitals.** The owner gets "There's
   already a therapist with that name.". Task 3 tests the `therapists_name_uniq` mapping.
4. **A month with no completed sessions, or no targets set.** Every active therapist still shows,
   with zeros, no "Target hit" mark, and no NaN. This is Task 2's tests.
5. **A booking whose therapist has since been switched off.** The booking page shows the name
   with "(switched off)". Re-saving that same therapist is allowed, and choosing another works.
   Task 1 asserts the same-therapist allowance. Task 5 renders it.

---

### Task 1: Migration `0010_therapists.sql`

**Files:**
- Create: `supabase/migrations/0010_therapists.sql`
- Test: `tests/therapists-migration.test.mjs`

**Interfaces:**
- Produces (database):
  - **Table `therapists`:**
    - `id uuid`, `full_name text`, `active boolean`, `sort_order int`, `created_by uuid null`,
      `created_at timestamptz`
    - unique index `therapists_name_uniq` on `lower(trim(full_name))`
  - **New `bookings` columns:**
    - `therapist_id uuid null`, FK `on delete restrict`
    - `therapist_set_by uuid null`, FK to `profiles`, `on delete set null`, so the default
      constraint name is `bookings_therapist_set_by_fkey`
    - `therapist_set_at timestamptz null`
  - **Index `bookings_therapist_hour_uniq`:** on `bookings (therapist_id, start_at)` where
    `therapist_id is not null and status not in ('cancelled', 'no_show')`.
  - **Table `bonus_targets`:**
    - one row, `id = 1`
    - `sessions_per_month smallint null check (sessions_per_month > 0)`
    - `days_per_month smallint null check (days_per_month between 1 and 31)`
    - `updated_at`
  - **RPCs:**
    - `add_therapist(p_full_name text) returns jsonb` (`{id, created}`)
    - `assign_therapist(p_booking_id uuid, p_therapist_id uuid) returns void`
    - `check_in_booking(p_booking_id uuid, p_therapist_id uuid) returns void`
    - `reschedule_booking(p_booking_id uuid, p_start_at timestamptz) returns boolean`
      (`true` = therapist cleared)

- [ ] **Step 1: Create the branch**

Run: `git switch -c feat/therapists`
Expected: `Switched to a new branch 'feat/therapists'`

- [ ] **Step 2: Write the failing test** `tests/therapists-migration.test.mjs`

Read the file the same way `tests/migrations.test.mjs` does, then write one test per rule:
- `"0010 creates therapists with a case-insensitive unique name and no delete"`
  - includes `create table if not exists public.therapists`
  - includes `therapists_name_uniq` and `lower(trim(full_name))`
  - does **not** match `/grant[^;]*\b(insert|delete)\b[^;]*public\.therapists\b/i`
- `"0010 stops a therapist being booked twice in one hour"`
  - includes `bookings_therapist_hour_uniq`
  - includes `status not in ('cancelled', 'no_show')`
  - includes `when unique_violation then` and `THERAPIST_BUSY`
- `"0010 requires a therapist to check in or complete, and locks finished sessions"`
  - includes `THERAPIST_REQUIRED`, `SESSION_LOCKED`, `THERAPIST_LOCKED` and
    `CHECKIN_NOT_ALLOWED`
- `"0010 lets the same switched-off therapist be re-saved"`: the `THERAPIST_INACTIVE` check is
  guarded by `is distinct from` against the booking's current `therapist_id`. Assert that
  `is distinct from` appears in the SQL.
- `"0010 replaces reschedule_booking so it reports a cleared therapist"`
  - includes `drop function if exists public.reschedule_booking(uuid, timestamptz)`
  - matches `/reschedule_booking\(p_booking_id uuid, p_start_at timestamptz\)\s*returns boolean/`
- `"0010 keeps bonus targets away from guests"`
  - includes `create table if not exists public.bonus_targets` and `public.is_owner()`
  - does **not** match `/grant[^;]*public\.bonus_targets[^;]*\banon\b/i`
- `"0010 exposes the four functions to signed-in staff only"`
  - for each of `add_therapist(text)`, `assign_therapist(uuid, uuid)`,
    `check_in_booking(uuid, uuid)` and `reschedule_booking(uuid, timestamptz)`: includes
    `revoke execute on function public.<sig> from public, anon` and
    `grant execute on function public.<sig> to authenticated`

- [ ] **Step 3: Run the test to verify it fails**

Run: `node --experimental-strip-types --test tests/therapists-migration.test.mjs`
Expected: FAIL with `ENOENT … 0010_therapists.sql`

- [ ] **Step 4: Write `supabase/migrations/0010_therapists.sql`**

Header comment, in the style of `0008`: "Run in the Supabase SQL editor after 0009, BEFORE the
new dashboard goes live. Safe to run twice."

The rules are in the spec, under Design → Database. Implementation notes:
- **Read access:** `therapists` gets RLS, `select using (is_staff())` and
  `update using/with check (is_owner())`. Grant `select` and
  `update (full_name, active, sort_order)` to `authenticated`.
- **Status trigger:** a new `before update of status` trigger, `bookings_therapist_rules`. It
  raises `THERAPIST_REQUIRED` when the new status is `arrived` or `completed`, the status
  changed, and `therapist_id` is null. It raises `SESSION_LOCKED` when
  `old.status = 'completed'`, the new status differs, `auth.uid() is not null` and
  `not is_owner()`.
- **`add_therapist`:** compare on `lower(trim(full_name)) = lower(trim(p_full_name))`. For
  `created_by` use `auth.uid()`.
- **`assign_therapist`, the order of checks:**
  1. `is_staff()` → `NOT_ALLOWED`
  2. `select … for update` → `BOOKING_NOT_FOUND`
  3. cancelled → `BOOKING_CANCELLED`
  4. `completed` or `no_show` and `not is_owner()` → `THERAPIST_LOCKED`
  5. if `p_therapist_id is null` and the status is `arrived` or `completed` →
     `THERAPIST_REQUIRED`
  6. if `p_therapist_id is distinct from b.therapist_id` and the therapist is missing or
     inactive → `THERAPIST_INACTIVE`
  7. update `therapist_id`, `therapist_set_by = auth.uid()` and `therapist_set_at = now()`

  Wrap it in `exception when unique_violation then raise exception 'THERAPIST_BUSY'`.
- **`check_in_booking`:** status must be `confirmed` (otherwise `CHECKIN_NOT_ALLOWED`). Then
  `perform public.assign_therapist(...)`, then set `status = 'arrived'` and
  `checked_in_at = now()`.
- **`reschedule_booking`:** keep the body from `0001_init.sql:306-330`. Before the update, check
  whether another non-cancelled, non-no-show booking at `p_start_at` has the same
  `therapist_id`. If so, null `therapist_id`, `therapist_set_by` and `therapist_set_at` in the
  same update and return `true`. Otherwise return `false`.
- **`bonus_targets`:** RLS `select` and `update` `using (is_owner())`. Grant `select` and
  `update` to `authenticated`. Seed with `insert … (id) values (1) on conflict do nothing`.

- [ ] **Step 5: Run the test to verify it passes**

Run: `node --experimental-strip-types --test tests/therapists-migration.test.mjs`
Expected: PASS, 7 tests

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/0010_therapists.sql tests/therapists-migration.test.mjs
git commit -m "feat(db): therapists, one-per-hour rule and owner-only bonus targets"
```

### Task 2: Types and the monthly tally

**Files:**
- Modify: `src/lib/types.ts`
- Create: `src/lib/therapist-report.ts`
- Test: `tests/therapist-report.test.mjs`

**Interfaces:**
- **Produces, in `types.ts`:**
  - `type Therapist = { id: string; full_name: string; active: boolean; sort_order: number; created_by: string | null; created_at: string }`
  - `type BonusTargets = { sessions_per_month: number | null; days_per_month: number | null }`
  - `Booking` gains optional `therapist_id: string | null`, `therapist_set_by: string | null`,
    `therapist_set_at: string | null` and `therapist: { full_name: string; active: boolean } | null`
- **Produces, in `therapist-report.ts`:**
  - `isMonthString(v: unknown): v is string`, matching `^\d{4}-(0[1-9]|1[0-2])$`
  - `currentMonth(timeZone: string, now?: Date): string`, which is `todayIn(...).slice(0, 7)`
  - `shiftMonth(month: string, delta: number): string`
  - `monthRange(month: string, timeZone: string): [string, string]`, the ISO
    `[first day 00:00, first day of the next month 00:00)` in spa time, built from `dayRange`
  - `type TallyBooking = { therapist_id: string | null; start_at: string; price: number | string; status: BookingStatus }`
  - `type TherapistTally = { id: string; name: string; active: boolean; sessions: number; days: number; takings: number; sessionsHit: boolean | null; daysHit: boolean | null }`
    (`null` = no target set)
  - `tallyTherapists(bookings: TallyBooking[], therapists: Therapist[], targets: BonusTargets, timeZone: string): { rows: TherapistTally[]; unassigned: number }`
    - **Which rows:** every active therapist, plus switched-off ones with `sessions > 0`.
    - **Order:** `sessions` descending, then `name`.
    - **`unassigned`:** completed bookings with a null `therapist_id`.

- [ ] **Step 1: Write the failing tests** `tests/therapist-report.test.mjs`

Use the fixture style from `tests/operations.test.mjs`, with therapists Ama (`t1`, active), Esi
(`t2`, active) and Kofi (`t3`, switched off).
- `"monthRange covers a whole Accra month"`:
  `monthRange("2026-11", "Africa/Accra")` deep-equals
  `["2026-11-01T00:00:00.000Z", "2026-12-01T00:00:00.000Z"]`
- `"monthRange follows a timezone ahead of UTC"`:
  `monthRange("2026-11", "Africa/Lagos")[1]` is `"2026-11-30T23:00:00.000Z"`
- `"shiftMonth crosses years"`: `shiftMonth("2026-12", 1)` is `"2027-01"`, and
  `shiftMonth("2026-01", -1)` is `"2025-12"`
- `"isMonthString rejects month 13 and day strings"`: `"2026-13"` → false, `"2026-11-06"` →
  false, `"2026-11"` → true
- `"only completed sessions count"`: for t1, one each of completed, cancelled, no_show,
  confirmed and arrived → Ama has `sessions === 1`
- `"several sessions on one day count as one day"`: t1 completed at 09:00Z, 10:00Z and the next
  day 09:00Z (Accra) → `sessions 3, days 2`
- `"days follow the spa's timezone"`: in Africa/Lagos, t1 completed at `2026-11-06T23:30:00Z`
  and `2026-11-07T08:00:00Z` → `days 1` (both are 7 Nov local)
- `"takings add up string prices"`: prices `"150.00"` and `200` → `takings 350`
- `"targets mark who hit them"`: targets `{ sessions_per_month: 2, days_per_month: 3 }` and Ama
  with 2 sessions on 2 days → `sessionsHit true, daysHit false`
- `"no targets means no marks"`: targets both null → `sessionsHit === null && daysHit === null`
- `"an empty month still lists active therapists with zeros"`: no bookings → rows are Ama and Esi
  with `sessions 0, days 0, takings 0`; Kofi is absent; `unassigned 0`
- `"a switched-off therapist with sessions is still listed"`: t3 completed once → Kofi is
  present with `active false`
- `"sessions with no therapist are counted separately"`: two completed with
  `therapist_id null` → `unassigned 2`
- `"busiest therapist comes first"`: Esi 2 sessions, Ama 1 → `rows[0].name === "Esi"`

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --experimental-strip-types --test tests/therapist-report.test.mjs`
Expected: FAIL with `Cannot find module … therapist-report.ts`

- [ ] **Step 3: Add the types and implement `src/lib/therapist-report.ts`**

Reuse `todayIn`, `dayRange` and `localDateOf` from `src/lib/time.ts`. Use `Number(price)` for
takings.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --experimental-strip-types --test tests/therapist-report.test.mjs`
Expected: PASS, 14 tests

- [ ] **Step 5: Commit**

```bash
git add src/lib/types.ts src/lib/therapist-report.ts tests/therapist-report.test.mjs
git commit -m "feat: monthly therapist tally for bonus targets"
```

### Task 3: Error messages and server actions

**Files:**
- Modify: `src/lib/format.ts` (`ERRORS`)
- Modify: `src/app/dashboard/actions.ts`
- Test: `tests/staff-errors.test.mjs` (append)

**Interfaces:**
- **Consumes:** Task 1's RPCs; `Therapist` and `BonusTargets` from Task 2.
- **Produces:** these exports from `src/app/dashboard/actions.ts`. All of them call `refresh()`
  on success.
  - **`addTherapist(_prev: ActionResult | null, formData: FormData): Promise<ActionResult>`**
    - **Who:** staff.
    - **Form field:** `full_name`.
    - **Messages:** `"<name> added."`, or `"<name> is already on the list."` when `created` is
      false.
  - **`addTherapistToBooking(bookingId: string, name: string): Promise<ActionResult>`**
    - **Who:** staff.
    - **What:** `add_therapist` then `assign_therapist`.
  - **`assignTherapist(bookingId: string, therapistId: string | null): Promise<ActionResult>`**
    - **Who:** staff.
    - **Message:** `"Therapist saved."`
  - **`checkInBooking(bookingId: string, therapistId: string): Promise<ActionResult>`**
    - **Who:** staff.
    - **What:** calls `check_in_booking`.
  - **`updateTherapist(id: string, changes: { full_name?: string; active?: boolean; sort_order?: number }): Promise<ActionResult>`**
    - **Who:** the owner only (`staffOrError(true)`).
    - **Validation:** trims `full_name` and checks it is 2–100 characters, using the
      `THERAPIST_NAME_INVALID` copy.
  - **`saveBonusTargets(_prev: ActionResult | null, formData: FormData): Promise<ActionResult>`**
    - **Who:** the owner only.
    - **Form fields:** `sessions_per_month` and `days_per_month`. Blank → `null`. Sessions: an
      integer from 1 to 999. Days: 1–31.
    - **What:** updates `bonus_targets` where `id = 1`, with the message `"Targets saved."`
- **Changed:**
  - **`rescheduleBooking`:** reads the boolean RPC result. When it's `true`, the message is
    `"Booking moved. The therapist is busy at the new time, so choose another."`; otherwise
    `"Booking moved."`.
  - **`setBookingStatus`:** drop `"arrived"` from the allowed list and stop writing
    `checked_in_at`. Check-in now goes only through `checkInBooking`.
- **Validation:** check UUID arguments with `z.uuid()`, as the existing actions do.

- [ ] **Step 1: Write the failing tests**, appended to `tests/staff-errors.test.mjs`

Import `friendlyError`. Test `"therapist errors read as plain sentences"`: for each row of the
Global Constraints table, `friendlyError({ message: <code or a Postgres-style message containing it> })`
equals the exact copy. For `therapists_name_uniq`, use
`'duplicate key value violates unique constraint "therapists_name_uniq"'`.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --experimental-strip-types --test tests/staff-errors.test.mjs`
Expected: FAIL, with "Something went wrong" ≠ the expected copy

- [ ] **Step 3: Add the nine entries to `ERRORS`, and write the actions**

- [ ] **Step 4: Run the checks**

Run: `npm test` and `npm run typecheck`
Expected: all tests pass and `tsc` exits 0.

The two `setBookingStatus("arrived")` callers in `booking-controls.tsx` will fail typecheck only
if you narrow the type. Leave `BookingStatus` as it is, so Task 5 can replace the callers.

- [ ] **Step 5: Commit**

```bash
git add src/lib/format.ts src/app/dashboard/actions.ts tests/staff-errors.test.mjs
git commit -m "feat: therapist actions, check-in through the database, plain error messages"
```

### Task 4: Therapists on the Staff page

**Files:**
- Modify: `src/app/dashboard/staff/page.tsx`
- Create: `src/app/dashboard/staff/therapist-controls.tsx`

**Interfaces:**
- **Consumes:** `addTherapist`, `updateTherapist` and `Therapist`.
- **Produces:** `AddTherapistForm()` and `TherapistRowControls({ therapist }: { therapist: Therapist })`,
  both client components.

- [ ] **Step 1: Add a "Therapists" section** to `StaffList`, below the logins card and above
  "Add a staff member"
  - **Intro line:** "Therapists don't sign in. Reception chooses who does each session, and can
    add a new name while doing it."
  - **The list:** query `therapists`, ordered `active desc`, then `sort_order`, then
    `full_name`. Each row shows:
    - the name
    - "Added by {profile name} · {formatDate(created_at, tz, 'short')}", with names from the
      `profiles` already loaded on this page; when `created_by` is null, just the date
    - `TherapistRowControls`: an inline rename input with Save, and a Switch off / Switch on
      button. Switching off asks first: "Switch off {name}? They'll disappear from the picker.
      Past sessions keep their name."
  - **Dimming:** switched-off rows use `opacity-60`, as deactivated staff do.
  - **Below the list:** `AddTherapistForm`, with one `full_name` field and an "Add therapist"
    button.

- [ ] **Step 2: Check it**

Run: `npm run typecheck` and `npm run lint`
Expected: both exit 0

- [ ] **Step 3: Commit**

```bash
git add src/app/dashboard/staff
git commit -m "feat: owner manages the therapist list on the Staff page"
```

### Task 5: Therapist on the booking page and check-in

**Files:**
- Modify: `src/app/dashboard/bookings/[id]/page.tsx`
- Modify: `src/app/dashboard/bookings/[id]/booking-controls.tsx` (`StatusActions`)

**Interfaces:**
- **Consumes:** `assignTherapist`, `addTherapistToBooking`, `checkInBooking`,
  `setBookingStatus`, `Therapist` and `Booking.therapist`.
- **Produces:** `StatusActions({ id, status, started, therapistId, therapists, busyIds, isOwner })`.
  - `therapists: Pick<Therapist, "id" | "full_name" | "active">[]` contains the active ones plus
    the current one, even if it's switched off.
  - `busyIds: string[]`

- [ ] **Step 1: Load the data in `BookingDetail`**
  - **The booking:** `select("*, therapist:therapists(full_name, active), setter:profiles!bookings_therapist_set_by_fkey(full_name)")`.
  - **Active therapists:** a separate query.
  - **`busyIds`:** the `therapist_id`s of other bookings with the same `start_at`, where
    `status not in (cancelled, no_show)` and `therapist_id` is not null.
  - **Who's asking:** `isOwner` comes from `requireStaff()` (`role === "owner"`).

- [ ] **Step 2: Show it**
  - **Details list:** a "Therapist" item, placed after "Bed". It shows the name, plus
    " (switched off)" when the therapist is inactive, or "Not chosen yet".
  - **The picker, inside `StatusActions`:** shown when the status is `confirmed` or `arrived`,
    or when the status is `completed`/`no_show` and `isOwner`.
    - **Busy therapists:** ids in `busyIds` other than the current one are `disabled`, with the
      suffix " — busy at this time".
    - **Last option:** "+ Add a new therapist". It reveals a name input and an "Add" button that
      calls `addTherapistToBooking`.
    - **Saving:** a "Save therapist" button appears when the picked therapist differs from the
      saved one, and calls `assignTherapist`.
    - **Who set it:** under the picker, "Set by {setter.full_name} at {formatTime(therapist_set_at)}"
      when set.
  - **When the picker isn't shown:** the Therapist item in the details list is enough.
- [ ] **Step 3: Change the buttons**
  - **"Check in":** enabled when a therapist is picked (saved or not). It calls
    `checkInBooking(id, picked)`. With nothing picked, it's disabled with the hint "Choose the
    therapist first".
  - **"Mark session completed":** enabled only when a therapist is saved and the picker matches
    it. Otherwise it shows the same hint.
  - **"Back to confirmed"** (from completed): rendered only when `isOwner`.

- [ ] **Step 4: Check it**

Run: `npm run typecheck` and `npm run lint`
Expected: both exit 0

- [ ] **Step 5: Commit**

```bash
git add "src/app/dashboard/bookings/[id]"
git commit -m "feat: choose the therapist on the booking page; check-in requires one"
```

### Task 6: Therapist on the day view and bookings list

**Files:**
- Modify: `src/app/dashboard/page.tsx:43-57` (both queries) and `:226-230` (the card footer)
- Modify: `src/app/dashboard/bookings/page.tsx:51` (the query) and `:141` (the meta line)

**Interfaces:**
- **Consumes:** `Booking.therapist`

- [ ] **Step 1: Embed the name in the queries** with
  `select("*, therapist:therapists(full_name, active)")`, keeping the retry branch the same.
- [ ] **Step 2: Show it**
  - **Day view card footer:** `{bedLabel(...)} · {name}`, or a muted `· No therapist` (class
    `text-stone-400`).
  - **Bookings list:** `· {name}` after the bed label. Show nothing when there's no therapist.
- [ ] **Step 3: Check it**

Run: `npm run typecheck` and `npm run lint`
Expected: both exit 0

- [ ] **Step 4: Commit**

```bash
git add src/app/dashboard/page.tsx src/app/dashboard/bookings/page.tsx
git commit -m "feat: show each session's therapist on the schedule and bookings list"
```

### Task 7: Therapists and targets in Reports

**Files:**
- Modify: `src/app/dashboard/reports/page.tsx`
- Create: `src/app/dashboard/reports/therapist-section.tsx` (server)
- Create: `src/app/dashboard/reports/targets-form.tsx` (client)

**Interfaces:**
- **Consumes:**
  - `isMonthString`, `currentMonth`, `shiftMonth`, `monthRange` and `tallyTherapists` (Task 2)
  - `saveBonusTargets` (Task 3)
- **Produces:**
  - `TherapistSection({ month, days, settings }: { month: string; days: number; settings: Settings })`
  - `TargetsForm({ targets }: { targets: BonusTargets })`

- [ ] **Step 1: Read the month in `Report`**
  - `month = isMonthString(params.month) ? params.month : currentMonth(tz)`, clamped so it's
    never later than `currentMonth(tz)`.
  - Render `<TherapistSection>` after the existing two-column grid, outside the `days` `Swap`.
  - The existing 7/30/90 links keep `&month=` in their URLs.
- [ ] **Step 2: Build `TherapistSection`**
  - **Heading:** "Therapists".
  - **Month picker:** ‹ / › links (`?days=${days}&month=...`), with the month shown as "November
    2026". The › link is hidden on the current month.
  - **Queries:**
    - completed `bookings` (`therapist_id, start_at, price, status`) in `monthRange`, with
      `.limit(10000)`
    - all `therapists`
    - the one `bonus_targets` row
  - **The table**, built from `tallyTherapists` (`Bar` from this file can be reused for
    sessions):
    - **Columns:** Therapist, Sessions, Days, Takings (`formatMoney`).
    - **Progress:** when a target is set, Sessions shows "34 / 40" and Days shows "18 / 20".
      Each hit target gets a small "Target hit" badge in gold, `bg-gold-100 text-gold-800`.
    - **Switched-off therapists:** " (switched off)" after the name.
    - **Unassigned sessions:** when `unassigned > 0`, a line under the table: "{n} completed
      session{s} this month have no therapist."
    - **An empty table:** "Add therapists on the Staff page."
  - **Under it:** `TargetsForm`, with two number inputs, "Sessions a month" and "Days a month"
    (blank = no target), and a "Save targets" button.
- [ ] **Step 3: Check it**

Run: `npm test`, `npm run typecheck` and `npm run lint`
Expected: all exit 0

- [ ] **Step 4: Commit**

```bash
git add src/app/dashboard/reports
git commit -m "feat: monthly therapist sessions, days and takings against bonus targets"
```

### Task 8: Verify, migrate, ship

**Files:** none new.

- [ ] **Step 1: Run the whole suite and a build**

Run: `npm test`, `npm run typecheck`, `npm run lint` and `npm run build`
Expected: all exit 0

- [ ] **Step 2: Try it in the running app** (see the `run` skill)

Go through the spec's "check by hand" list, as far as the local environment allows. If local
uses the live Supabase, the migration must have run first (Step 3).

- [ ] **Step 3: Hand Eugene the migration**

Give Eugene the full SQL of `0010_therapists.sql` to paste at
`supabase.com/dashboard/project/nczogjzkponenexzapor/sql/new`. Wait until he confirms it ran
without errors.

- [ ] **Step 4: Probe it read-only** with the anon key from `.env.local`

- `GET /rest/v1/therapists?select=id` → `[]`. A missing table would return `PGRST205`.
- `GET /rest/v1/bonus_targets?select=id` → `[]`. Anon can't see it.

- [ ] **Step 5: Ask Eugene before merging to `main` and pushing**

Pushing to `main` deploys to the live site.

- [ ] **Step 6: Update the `rebrand-pending-steps` memory**

Record that the live database is current through 0010.
