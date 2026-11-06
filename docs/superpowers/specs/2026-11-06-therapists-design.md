# Therapist tracking and monthly bonus counts: design

Date: 2026-11-06 · Status: waiting for Eugene's approval

## Why

The owner wants to know which therapist is giving each massage: the one happening right now and
any past session. He also wants to reward therapists who reach a monthly target of sessions or
days worked with a bonus. So the counts have to be right, and hard to argue with.

Reception decides which therapist does each session, usually on the day. Guests never choose a
therapist.

## Goals

1. There's a list of therapists. Reception can add a new name right where they pick the
   therapist, so they're never stuck when someone new starts. Only the owner can rename or
   switch off a therapist.
2. Reception assigns a therapist to each booking. A session can't be checked in or completed
   without one.
3. A therapist is never on two bookings in the same hour. The database enforces this.
4. The day view, bookings list and booking page show the therapist.
5. For any calendar month, the owner sees each therapist's completed sessions, days worked and
   takings against two optional targets.

## Non-goals

- Therapist logins, working hours, days off, or marking who came in each day.
- Online booking times that depend on therapists. The booking page doesn't change.
- Working out bonus amounts or pay. The owner decides those himself.
- A full change history. Only the latest assignment is kept, with who made it and when.
- Choosing a therapist on the new-booking form. Reception assigns one on the booking page.

## Anti-goals (failures even if it technically works)

- A guest sees a therapist's name anywhere: the booking page, booking lookup, emails or
  WhatsApp messages. This protects the therapists' privacy and safety.
- Counts the owner can't trust. Cancelled sessions and no-shows never count, and receptionists
  can't change the therapist on a finished session.
- The live site breaks during rollout.

## Constraints

- **Next.js 16 with Cache Components.** Read the relevant guide in `node_modules/next/dist/docs/`
  before writing code (see `AGENTS.md`).
- **Migrations are pasted by hand.** Claude has no database password. Eugene pastes migrations
  into the Supabase SQL editor, so the migration must be safe to run twice. `main`
  auto-deploys to Vercel, so the migration has to run **before** the code is pushed.
- **One-hour bookings.** Every booking is exactly one hour and starts on the hour: `create_booking`
  and `reschedule_booking` set `end_at = start_at + 1 hour`. So "the same hour" means "the same
  `start_at`". The existing bed rule works the same way (`bookings_slot_room_uniq` on
  `(start_at, room)`).
- **Settings are public.** `spa_settings` can be read by anyone (policy "settings are public",
  and `getSettings()` selects `*`), so bonus targets must **not** be stored there.
- **Two beds.** At most two sessions run at once.
- **How staff write bookings.** Staff only change bookings through column grants
  (`0001_init.sql`: status, name, phone, email, notes; `0007`: acknowledged_at, reminded_at) or
  through `security definer` functions.

## Approaches considered

| | Approach | Trade-off |
| --- | --- | --- |
| **A (chosen)** | A simple therapist list, plus a therapist on each booking. The database refuses the same therapist twice in one hour. | Therapists can't sign in to see their own schedule; reception tells them. |
| B | Therapists as dashboard logins | Each therapist needs an email and password, and someone has to decide what they can see (guest phone numbers). Nobody asked for it. |
| C | The full therapist design in `IMPLEMENTATION_PLAN.md` §1c and §1g: working hours, days off, booking times that depend on who's working | Reception decides on the day, so the booking page shouldn't depend on therapists. It's much bigger. |
| D | A free-text "therapist" box on the booking | Typos break both the double-booking check and the counts. |

Eugene picked A on 2026-11-06. Therapist logins (B) can be added on top later without redoing
anything.

## Design

### Database: `supabase/migrations/0010_therapists.sql`

**`therapists`**
- **Columns:**
  - `id uuid pk default gen_random_uuid()`
  - `full_name text not null`, 2–100 characters after trimming
  - `active boolean not null default true`
  - `sort_order int not null default 0`
  - `created_by uuid null references profiles (id) on delete set null`
  - `created_at timestamptz not null default now()`
- **No duplicate names:** a unique index on `lower(trim(full_name))`. Two people called Ama would
  look identical in the picker, so whoever adds the second one adds an initial ("Ama K.").
- **Who can do what:**
  - **Read:** all staff (`is_staff()`). Nobody can read it from outside the dashboard.
  - **Insert:** all staff, owner and reception, but only through `add_therapist` (below), which
    fills in `created_by`.
  - **Update** (rename, switch off or on, sort order): the owner only (`is_owner()`).
- **No deleting.** Don't grant `delete`. Switching a therapist off keeps their name on old
  bookings and in reports.

**New columns on `bookings`**
- `therapist_id uuid null references therapists (id) on delete restrict`
- `therapist_set_by uuid null references profiles (id) on delete set null`
- `therapist_set_at timestamptz null`

Don't grant direct `update` on these columns. They're only changed through the functions below,
so the "who set it" stamp can't be skipped.

**One therapist per hour**
```sql
create unique index if not exists bookings_therapist_hour_uniq
  on public.bookings (therapist_id, start_at)
  where therapist_id is not null and status not in ('cancelled', 'no_show');
```
A no-show frees the therapist for a walk-in in the same hour. It doesn't free the bed: the bed
rule stays as it is.

**Therapist required to check in or complete.** In a `before update` trigger (extend
`bookings_before_update` or add a new one): when `status` changes to `arrived` or `completed`
and `therapist_id` is null, raise `THERAPIST_REQUIRED`. The trigger only fires when the status
changes, so older completed bookings with no therapist stay valid.

**Only the owner reopens a finished session.** In the same trigger: when `status` changes
*from* `completed` and the caller is signed in but isn't the owner, raise `SESSION_LOCKED`.
Without this, a receptionist could set a session back to confirmed, change its therapist and
complete it again, which would get around `THERAPIST_LOCKED`. The receptionist's "Back to
confirmed" button on completed bookings goes away. No-shows get the same lock: reception can
cancel a no-show (to free the bed) but can't change it to anything else, so a no-show can't become
a counted session. Running SQL in the editor (no signed-in user) isn't affected.

**`add_therapist(p_full_name text) returns jsonb`**
- **Setup:** `security definer`, staff only. It's the only way therapists get created, so the
  Staff page and the booking page both use it. `therapists` gets no `insert` grant.
- **What it does:**
  - Trims the name. If it isn't 2–100 characters → `THERAPIST_NAME_INVALID`.
  - If an active therapist already has that name (ignoring case and spaces), returns
    `{"id": <theirs>, "created": false}`.
  - If a switched-off therapist has that name → `THERAPIST_SWITCHED_OFF`.
  - Otherwise inserts with `created_by = auth.uid()` and returns `{"id": <new>, "created": true}`.

**`assign_therapist(p_booking_id uuid, p_therapist_id uuid)`**
- **Setup:** `security definer`, staff only (otherwise `NOT_ALLOWED`).
- **Rules, in order:**
  - No booking with that id → `BOOKING_NOT_FOUND`.
  - The booking is cancelled → `BOOKING_CANCELLED`.
  - The booking is `completed` or `no_show` and the caller isn't the owner →
    `THERAPIST_LOCKED`. This keeps bonus counts honest.
  - The therapist doesn't exist or is switched off → `THERAPIST_INACTIVE`. Re-saving the
    therapist already on the booking is allowed, even if they're switched off.
  - A null therapist clears the assignment. If the booking is `arrived` or `completed`, that
    raises `THERAPIST_REQUIRED` instead.
  - The therapist is already on another booking that hour (the unique index refuses it) →
    `THERAPIST_BUSY`. Catch the `unique_violation` and raise the friendly code.
- **Stamp:** sets `therapist_set_by = auth.uid()` and `therapist_set_at = now()`.

**`check_in_booking(p_booking_id uuid, p_therapist_id uuid)`**
- **What it does:** assigns the therapist (same rules as above), then sets
  `status = 'arrived'` and `checked_in_at = now()`, all in one call.
- **Why one call:** check-in can't half-happen.
- **It also fixes a likely bug.** Today `setBookingStatus` writes `checked_in_at` directly, but
  no migration grants staff `update` on that column. Check-in may already be failing on the
  live site. This function avoids the problem either way.

**`reschedule_booking` change**
- **The rule:** if the booking moves to an hour where its therapist is already booked, clear the
  therapist and both stamps instead of failing. Otherwise keep the therapist.
- **Why that's safe:** only `confirmed` bookings can be rescheduled, so clearing never breaks
  `THERAPIST_REQUIRED`.
- **What reception sees:** the action tells them, e.g. "Booking moved. Ama is busy at the new
  time, so choose another therapist."

**`bonus_targets`**
- **What it is:** a single-row table (`id smallint pk default 1 check (id = 1)`).
- **Columns:**
  - `sessions_per_month smallint null check (> 0)`
  - `days_per_month smallint null check (between 1 and 31)`
  - `updated_at timestamptz`
- **Who can see it:** the owner only, for both reading and writing. Insert the one row in the
  migration.
- **Meaning:** null means no target.

**Unchanged**
- `get_public_booking`, `create_booking`, the booking emails and the WhatsApp message text.
  None of them return or mention the therapist.

**Error messages.** Add to the friendly messages in `src/lib/format.ts`:

| Code or case | Message |
| --- | --- |
| `THERAPIST_BUSY` | "That therapist already has a guest at this time." |
| `THERAPIST_REQUIRED` | "Choose the therapist first." |
| `THERAPIST_INACTIVE` | "That therapist has been switched off." |
| `THERAPIST_LOCKED` | "Only the owner can change the therapist on a finished session." |
| A duplicate therapist name, on the Staff page | "There's already a therapist with that name." |

### Staff page (owner only, `src/app/dashboard/staff`)

A new **Therapists** section, separate from the dashboard logins, with the line "Therapists don't
sign in. Reception chooses who does each session."
- **The list:** active therapists first, then switched-off ones (dimmed).
- **Each row:** the name (renamable), "Added by Abena · 6 Nov" (from `created_by` and
  `created_at`), and a switch-off / switch-on control. The "added by" line lets the owner spot
  names he didn't expect.
- **Adding:** an add form with just a name. Reception adds names from the booking page instead,
  because this page is owner-only.
- **Switching someone off:** they drop out of the pickers. Bookings already assigned to them keep
  their name, and the booking page shows "(switched off)" so reception can reassign.

### Booking page (`src/app/dashboard/bookings/[id]`)

- **Details list:** a "Therapist" row with the name, or "Not chosen yet".
- **Therapist panel:**
  - **When it shows:** while the booking is `confirmed` or `arrived`. The owner also sees it on
    `completed` and `no_show` bookings.
  - **The picker:** active therapists, ordered by `sort_order` then name. Therapists already on
    another booking in the same hour (status not cancelled or no-show) are listed but disabled,
    marked "busy at this time".
  - **Adding a new name** (Eugene asked for this to be flexible): the last option in the picker
    is "+ Add a new therapist". It opens a name box, saves the therapist and picks them in one
    step.
    - If the name matches an existing therapist (ignoring case and spaces), the existing one is
      picked instead of showing an error.
    - If that existing therapist is switched off, say so: "Ama has been switched off. Ask the
      owner to switch them back on." Don't quietly use a switched-off therapist.
  - **Saving:** a Save button calls `assign_therapist`.
  - **Who set it:** underneath, "Set by Abena at 1:58 pm" (from `therapist_set_by` and
    `therapist_set_at`).
- **Status buttons:**
  - **Check in:** needs a therapist. It uses the therapist chosen in the picker and calls
    `check_in_booking`.
  - **Mark session completed:** also needs a saved therapist. If none is chosen, both buttons are
    disabled with the hint "Choose the therapist first". The database refuses it either way.

### Day view (`src/app/dashboard/page.tsx`)

- **On each booking card:** the therapist's name next to the bed label ("Bed 1 · Ama"). When
  there isn't one, it shows a muted "No therapist".
- **Who's in now:** the current hour is already highlighted, so the owner can see at a glance
  who's with which guest.
- **Getting the name:** embed it in the query, e.g. `select("*, therapist:therapists(full_name, active)")`.

### Bookings list (`src/app/dashboard/bookings/page.tsx`)

Show the therapist's name in the small line under each booking, next to the bed label.

### Reports (owner only, `src/app/dashboard/reports/page.tsx`)

A new **Therapists** section with its own month picker.
- **The month:** `?month=YYYY-MM`, defaulting to the current month in the spa's timezone, with
  ‹ › links. It can't go past the current month. It's separate from the 7/30/90-day range at the
  top, because bonuses are monthly.
- **The table**, one row per therapist:
  - **Sessions:** completed bookings for that therapist whose `start_at` falls in the month, in
    spa time.
  - **Days:** the number of different local dates among those sessions. A day counts only if the
    therapist completed at least one session that day (Eugene confirmed this).
  - **Takings:** the total price of those sessions.
  - **Progress:** against each target that's set, shown as "34 / 40", with a "Target hit" mark
    when it's reached. The two targets are shown and marked separately.
- **Who's listed:** switched-off therapists appear only in months where they have sessions.
- **Sessions with no therapist:** if any completed sessions that month have none (older bookings),
  a line under the table says how many.
- **Setting targets:** a small form in the same section, with two number boxes, "Sessions a
  month" and "Days a month". Blank means no target. It saves to `bonus_targets`, and the one
  target applies to every therapist.
- **Where the counting lives:** in a pure function in `src/lib/therapist-report.ts` (booking
  rows + targets + timezone → one row per therapist), so it can be unit tested.

### Types

Add `Therapist` and `BonusTargets` to `src/lib/types.ts`. Add optional `therapist_id`,
`therapist_set_by`, `therapist_set_at` and an embedded `therapist` to `Booking`.

## Rollout

1. Write `0010_therapists.sql`, with a string-check test like `tests/migrations.test.mjs`.
2. Eugene runs it in the Supabase SQL editor.
3. Confirm it worked with a read-only REST probe using the anon key. A missing table returns
   `PGRST205`; a table that's there but hidden returns `[]`.
4. Only then push the code. Code pushed before the migration breaks the dashboard, because it
   asks for therapist columns that don't exist yet.
5. The owner adds therapists on the Staff page and sets targets in Reports.

## Testing

- **Checks to run:** `npm test`, `npm run typecheck`, `npm run lint`.
- **Unit tests for the report counting:**
  - month edges in `Africa/Accra` (a session at 11:30 pm on the last day of the month)
  - several sessions on one day count as one day
  - cancelled and no-show sessions are left out
  - targets hit, not hit, or not set
  - a switched-off therapist with sessions still appears
- **Migration test:** the unique index with its `where` clause, `THERAPIST_REQUIRED`, no
  `delete` grant on `therapists`, and `bonus_targets` locked to the owner.
- **Check by hand in the running app:**
  - check-in without a therapist is refused
  - a receptionist adds a new therapist from the picker and checks a guest in with them
  - typing an existing name in a different case picks the existing therapist
  - a receptionist can't rename or switch off a therapist
  - the same therapist can't be put on two bookings in one hour
  - a reschedule clash clears the therapist and says so
  - a receptionist can't change the therapist on a completed booking
  - a receptionist can't open Reports
  - a guest's booking page shows no therapist

## Left to the builder

- The exact layout and wording, within the existing dashboard styles.
- Whether completing a session assigns the therapist and completes it in one database call or
  two.
- How `reschedule_booking` reports that it cleared the therapist: a return value, or the action
  comparing before and after.
- Whether `sort_order` gets a control on the Staff page or therapists are just sorted by name.
