# Elara Spa — Implementation Plan: Receptionist & Owner Operations

Builds the scope in [PRD.md](PRD.md) following [USER_FLOWS.md](USER_FLOWS.md). Work through
the phases in order: each one leaves the app deployable.

Before writing Next.js code, read the relevant guide in `node_modules/next/dist/docs/`. This
project uses Next.js 16 with Cache Components, and APIs differ from older versions (see
[AGENTS.md](AGENTS.md)).

## 0. Starting point (what exists today)

| Area | Today | Gap against the PRD |
| --- | --- | --- |
| Roles | `profiles.role` = owner / receptionist; `is_staff()`, `is_owner()`; RLS on all tables; owner pages use `requireOwner()`; owner actions use `staffOrError(true)` | No grantable permissions |
| Availability | Per **hour**, limited by `spa_settings.capacity` (rooms); `assign_room()` locks the hour and picks a room; unique index `(start_at, room)` | No therapists; one booking uses a room, not a person |
| Bookings | Statuses `confirmed / completed / cancelled / no_show`; cancelled can't reopen (trigger); no delete grants; customer details stored on each booking | No check-in / in-progress; transitions mostly unchecked; no cancel reason; no therapist; no "new" flag |
| Customers | None: name/phone/email repeated per booking | Need customer records, search, history, badges |
| Audit | `created_by`, `created_at`, `updated_at`, `cancelled_at` only | Need append-only log of who changed what |
| Notifications | `sendBookingConfirmation()` via Resend; failures only `console.error` | Need recorded outcomes, reminders, failure handling |
| Dashboard | Day schedule, bookings list, booking detail, new booking, feedback; owner: reports (with revenue), services, staff, settings | Needs-attention panel, week/month, customers, availability grid, operational reports, audit page |
| Guest | Book, view booking by reference, look up by reference + phone, feedback | Request cancel / change |

Availability is already computed live (`get_availability` RPC, no caching): keep it that way.

## 1. Key technical decisions

1. **Therapist is required on every non-cancelled booking.** Double-booking is prevented by a
   Postgres **exclusion constraint** (`btree_gist`) on `(therapist_id, tstzrange(start_at,
   end_at))`. This is overlap-safe for any duration, not just whole hours.
2. **Beds are the cap.** Elara has one room with two beds, so at most 2 appointments overlap.
   The existing `spa_settings.capacity` setting now means "treatment beds" and is set to 2. The
   existing `bookings.room` column is kept and now holds the bed number (1–2). The
   `(start_at, room)` unique index is replaced by an exclusion constraint on
   `(room, tstzrange(...))`. The column isn't renamed, to avoid breaking existing code.
3. **Serialisation.** Booking/rescheduling functions take `pg_advisory_xact_lock` on the
   booking's **local date** (low volume makes a per-day lock cheap and simple). Constraints are
   the final guard; the lock gives friendly errors instead of constraint violations.
4. **Status changes only through a function** (`set_booking_status`). Direct `update (status)`
   grants are revoked. A trigger also validates transitions, so even owner/service-role
   updates follow the workflow.
5. **Audit by trigger, not by app code.** `AFTER` triggers write `audit_log` from inside the
   database, so no code path can skip logging. `audit_log` has no update/delete grants for any
   API role.
6. **Permissions** are a `text[]` on `profiles` checked by `has_permission(p)`; the owner
   implicitly has all. RLS and `security definer` functions call it; server actions call the
   TS equivalent for early, friendly errors.
7. **Customers keyed by normalised phone** (`normalize_phone()`: digits only, `234XXXXXXXXXX`
   → `0XXXXXXXXXX`). Booking rows keep their customer snapshot columns (history of what was
   given at booking time); `customer_id` links to the live record.
8. **Notifications are recorded before sending** (row `queued`), then updated to `sent`,
   `failed` or `skipped`. The UI reads only these rows.
9. **Reminders** run from a Vercel Cron route once a day (works on the Hobby plan), and are
   idempotent through a unique key per booking + kind + channel.

## 2. Phases

### Phase 1 — Database migration `supabase/migrations/0003_operations.sql`

One migration, written to run safely on the live database (existing bookings must survive).

**1a. Extensions and helpers**
- `create extension if not exists btree_gist;`
- `normalize_phone(text) returns text` (immutable).
- `has_permission(p text) returns boolean`: `is_owner() or p = any(current profile's permissions)`.

**1b. Permissions**
- `profiles.permissions text[] not null default '{}'` with a check that every element is in
  `('manage_services','manage_staff','manage_hours')`.

**1c. Therapists**
```
therapists (id uuid pk, full_name text, active bool default true, sort_order int,
            profile_id uuid null references profiles, created_at)
therapist_hours (therapist_id fk, weekday smallint 0–6, start_hour smallint, end_hour smallint,
                 pk (therapist_id, weekday))            -- no row = day off
therapist_time_off (id, therapist_id fk, starts_on date, ends_on date, reason text,
                    created_by, created_at, check ends_on >= starts_on)
```
- **Backfill:** create therapists "Therapist 1 … Therapist N", where N = the highest `room`
  number used by any booking (at least 2), with hours = business hours every day. Set each
  existing booking's `therapist_id` to the therapist matching its `room`. This can't create
  overlaps because room+hour was already unique. The owner renames them in Staff later and
  deactivates any extra therapist once their upcoming bookings are moved.
- Set `spa_settings.capacity = 2` (two beds) and relabel it "Treatment beds" in Settings.
  Existing future bookings in bed 3 are kept. The migration prints how many exist so reception
  can move them; the cap only applies to new bookings and reschedules.

**1d. Customers**
```
customers (id uuid pk, full_name text, phone text, phone_normalized text unique,
           email text null, notes text null check (length <= 1000),
           created_at, updated_at)
```
- Index on `phone_normalized` (unique) and on `lower(full_name)` for search.
- **Backfill:** one customer per distinct `normalize_phone(customer_phone)` across bookings,
  using the most recent booking's name and email; set `bookings.customer_id`.

**1e. Bookings changes**
- Add: `therapist_id uuid not null references therapists` (after backfill), `customer_id uuid
  not null references customers` (after backfill), `checked_in_at`, `started_at`,
  `completed_at timestamptz`, `cancel_reason text check in (...)`, `cancel_note text`,
  `issue_note text`, `acknowledged_at timestamptz`, `acknowledged_by uuid`.
- Statuses: extend the check to `confirmed, checked_in, in_progress, completed, cancelled,
  no_show`.
- `services.duration_minutes smallint not null default 60 check (duration_minutes between 15
  and 240)`; `end_at = start_at + duration`.
- Constraints:
  ```sql
  alter table bookings add constraint bookings_therapist_no_overlap
    exclude using gist (therapist_id with =, tstzrange(start_at, end_at, '[)') with &&)
    where (status <> 'cancelled');
  alter table bookings add constraint bookings_room_no_overlap
    exclude using gist (room with =, tstzrange(start_at, end_at, '[)') with &&)
    where (status <> 'cancelled');
  drop index bookings_slot_room_uniq;
  ```
- Existing online bookings are marked acknowledged (`acknowledged_at = created_at`) so the
  "New" panel doesn't flood on day one.

**1f. Status workflow**
- Replace `bookings_before_update()` with a trigger that:
  - allows only the transitions in PRD §5 rule 6 (owner-only corrections check
    `is_owner()`);
  - enforces timing (check-in window, no-show after start, cancel before end);
  - requires `cancel_reason` when moving to `cancelled` (and `cancel_note` when reason is
    `other`);
  - stamps `checked_in_at` / `started_at` / `completed_at` / `cancelled_at`;
  - forbids changing `start_at`, `end_at`, `therapist_id` unless status is `confirmed`.
- `set_booking_status(p_id, p_status, p_reason default null, p_note default null)`: staff only.
- Revoke `update (status)` from `authenticated`.

**1g. Availability and booking functions** (replace existing ones in place)
- `free_therapist(p_start, p_end, p_preferred uuid default null, p_exclude_booking uuid default null)`
  → therapist id, or raises `SLOT_FULL` / `THERAPIST_BUSY` / `THERAPIST_OFF`. Checks working
  hours, time off, active flag and overlaps; picks the preferred therapist or the least-busy
  one that day (ties by `sort_order`).
- `assign_room()` (now picks a bed) → keep the hours/past/too-far checks; switch to range
  overlap; take the per-day advisory lock.
- `create_booking(..., p_therapist_id uuid default null)`: public callers can't choose a
  therapist (ignored); upserts the customer by normalised phone (staff path may update name and
  email; the public path never overwrites an existing customer's name, it only fills blanks);
  sets `acknowledged_at` for staff bookings. Keep the existing parameter names so current calls
  keep working.
- `reschedule_booking(p_id, p_start_at, p_therapist_id default null)`.
- `get_availability(p_date date, p_therapist_id uuid default null)` → `(slot_start,
  remaining int)`, where `remaining` is now the number of bookable therapists (capped by free
  beds). Keep the column name so the live site works during rollout. Public callers get
  counts only.
- `get_staff_availability(p_date date)` → `(therapist_id, slot_start, state, booking_id)` with
  `state in ('free','booked','off')`. Staff only.
- `acknowledge_booking(p_id)`.
- Drop the old signatures in the same migration, so no ambiguous overloads remain.

**1h. Audit log**
```
audit_log (id bigint generated always as identity pk, at timestamptz default now(),
           actor_id uuid null, actor_role text, action text, entity text, entity_id uuid,
           booking_id uuid null, customer_id uuid null, before jsonb, after jsonb, note text)
```
- `AFTER INSERT OR UPDATE` triggers on `bookings`, `customers`, `services`, `spa_settings`,
  `profiles`, `therapists`, `therapist_hours`, `therapist_time_off`, `booking_requests`,
  `notifications` (only `handled` changes). They store only the changed columns in
  `before`/`after`. `actor_id = auth.uid()`, null means guest or system.
- Action names: `booking.created`, `booking.rescheduled`, `booking.therapist_changed`,
  `booking.status_changed`, `booking.cancelled`, `booking.details_changed`,
  `booking.acknowledged`, `customer.created`, `customer.updated`, `service.*`, `settings.*`,
  `staff.*`, `permissions.changed`, `therapist.*`, `request.*`, `notification.handled`.
- RLS: owner reads all; receptionists read rows with `booking_id` or `customer_id` set. No
  insert/update/delete grants to `anon` or `authenticated`; triggers are `security definer`.

**1i. Notifications**
```
notifications (id uuid pk, booking_id fk, kind text check in
               ('confirmation','reminder','rescheduled','cancelled'),
               channel text check in ('email','sms','whatsapp'), recipient text null,
               status text check in ('queued','sent','failed','skipped'),
               error text null, provider_id text null, attempts int default 0,
               handled_at timestamptz null, handled_by uuid null, handled_note text null,
               created_at, updated_at)
unique (booking_id, kind, channel) where kind = 'reminder'
```
- Staff read; writes only from the server with the service-role client, except
  `mark_notification_handled(p_id, p_note)` for staff.

**1j. Guest requests**
```
booking_requests (id uuid pk, booking_id fk, kind text check in ('cancel','change'),
                  message text check (length <= 500), status text check in
                  ('open','approved','declined') default 'open', resolved_by uuid,
                  resolved_at, resolution_note text, created_at)
unique (booking_id) where status = 'open'
```
- `request_booking_change(p_reference, p_phone, p_kind, p_message)`: anon; reuses the
  reference + phone match from `find_booking`; refuses if the booking isn't `confirmed` or has
  started.
- `resolve_booking_request(p_id, p_status, p_note)`: staff.

**1k. RLS and grants updates**
- `services` write: `has_permission('manage_services')`.
- `therapists`, `therapist_hours`, `therapist_time_off` write: `has_permission('manage_staff')`
  (time off and hours also allowed with `manage_hours`).
- `profiles`: all writes go through functions `add_staff_profile`, `update_staff(p_id, role,
  active, permissions)`; only the owner may change roles, permissions or owner rows;
  `manage_staff` receptionists may only create/deactivate receptionists without permissions.
  Revoke direct insert/update/delete on `profiles` from `authenticated`.
- `spa_settings`: `set_business_hours(open, close)` requires `manage_hours`; everything else
  owner only.
- `customers`: staff select; staff update `full_name, email, notes, phone` (phone through
  `update_customer()` so `phone_normalized` stays in sync and duplicates give a clear error).

**Done when:** the migration runs on a copy of the live database without errors; existing
bookings have a therapist and a customer; the pgTAP tests in §3 pass.

### Phase 2 — Server layer

- `src/lib/types.ts`: new statuses, `Therapist`, `Customer`, `AuditEntry`, `Notification`,
  `BookingRequest`, `Permission`.
- `src/lib/auth.ts`: load `permissions` into `Staff`; add `can(staff, permission)` and
  `requirePermission(p)` (redirects to `/dashboard` with a message).
- `src/lib/format.ts`: map every new database error code (`THERAPIST_BUSY`, `THERAPIST_OFF`,
  `BAD_TRANSITION`, `CANCEL_REASON_REQUIRED`, `PHONE_IN_USE`, `REQUEST_OPEN`, …) to friendly
  messages in `friendlyError`.
- `src/app/dashboard/actions.ts`:
  - `setBookingStatus` → calls `set_booking_status` RPC with reason/note.
  - `rescheduleBooking` → accepts therapist.
  - new: `changeTherapist`, `acknowledgeBooking`, `addIssueNote`, `updateCustomer`,
    `resolveRequest`, `markNotificationHandled`, `retryNotification`, `saveTherapist`,
    `saveTherapistHours`, `addTimeOff`, `setPermissions`.
  - replace `staffOrError(ownerOnly)` with `staffOrError({ permission })`.
- Booking creation (`src/lib/booking-actions.ts`): pass therapist for staff; return
  confirmation status from Phase 4.

**Done when:** typecheck and lint pass and the existing pages work against the new schema
(therapist shown as plain text for now).

### Phase 3 — Dashboard UI

Follow the existing components (`PageHeader`, `StatusBadge`, `card`, `btn-*`, `Reveal`,
`Swap`) and keep every page usable at 360 px wide.

1. **Navigation** (`src/app/dashboard/nav.tsx`): Today · New booking · Customers ·
   Availability · Reports; then, by permission, Services · Staff & therapists · Settings ·
   Audit log. Filter with `can()` instead of `ownerOnly`.
2. **Today** (`/dashboard`): counts strip; **Needs attention** panel (late, overrunning, new
   online, guest requests, undelivered messages); appointments table with columns Time ·
   Customer · Service · Therapist · Status · Actions, and stacked cards below `sm`; Upcoming
   (next 7 days). Keep the existing day navigation.
3. **Status actions:** a single "next step" button plus a menu showing only allowed
   transitions; Cancel opens a dialog with a required reason.
4. **Booking form** (`src/components/booking-flow.tsx`, staff mode): therapist picker ("Any
   available" + free therapists for the chosen slot); phone-first customer lookup with
   match card and badges; alternatives when the slot is taken (F4). Guest mode is unchanged
   apart from counts.
5. **Booking detail** (`/dashboard/bookings/[id]`): therapist, customer link, timeline from
   `audit_log`, notifications with real statuses, resend, issue note, open guest request.
6. **Customers** (`/dashboard/customers`, `/dashboard/customers/[id]`): search (phone or
   name), list with badges and last visit; record page with edit form, history and change log.
7. **Availability** (`/dashboard/availability`): therapist × hour grid for a day; week and
   month calendar views showing counts per day, linking to the day.
8. **Staff & therapists** (`/dashboard/staff`): permission toggles per receptionist;
   therapist list, weekly hours editor, time off, with conflict lists (F15).
9. **Reports**: operational view for all staff; revenue sections only when the viewer is the
   owner.
10. **Audit log** (`/dashboard/audit`): owner only; filters for staff member, action, date,
    reference.

**Done when:** every flow in USER_FLOWS.md can be completed in the browser by the right role,
and the refusals in its last table behave as described.

### Phase 4 — Notifications

1. `src/lib/notify.ts`: `notify(bookingId, kind)` inserts a `queued` row (service-role
   client), picks channels by configuration (email if `RESEND_API_KEY` + `EMAIL_FROM` and the
   customer has an email; SMS/WhatsApp providers are interfaces only for now and return
   `skipped`), sends, and updates the row to `sent` (with the provider id), `failed` (with the
   error) or `skipped` (with the reason). Never throws to the caller.
2. Refactor `src/lib/email.ts` to return `{ ok, id | error }` instead of logging.
3. Call `notify` after create (confirmation), staff reschedule (rescheduled) and staff cancel
   (cancelled). Return the outcome to the UI for the message in F2 step 6.
4. Reminders: `src/app/api/cron/reminders/route.ts` (GET, requires `Authorization: Bearer
   ${CRON_SECRET}`) sends `reminder` for confirmed bookings tomorrow (Lagos time); add
   `vercel.json` with a daily cron at 09:00 UTC (10:00 Lagos). Safe to run twice.
5. `retryNotification` re-sends a failed or skipped row (`attempts + 1`).
6. Document `CRON_SECRET` in `.env.example` and README.

**Done when:** with Resend unset, the UI shows "Email not configured" and the item appears in
Needs attention; with a bad key it shows "failed" with the error; with a good key, "sent".

### Phase 5 — Guest requests

- `My booking` page (`src/app/(site)/book/[reference]`): "Request to cancel" and "Request
  another time" buttons (only while confirmed and not started), short form, success message
  (F10). The phone check reuses the existing lookup.
- Staff side is covered by Needs attention and the booking page (Phase 3).

### Phase 6 — Documentation and rollout

1. Update README (roles, permissions, therapists, rules, cron, env vars).
2. Rollout:
   1. Back up the database (Supabase → Database → Backups, or `pg_dump`).
   2. Run `0003_operations.sql` on a copy or a Supabase branch first; check the backfill
      counts (bookings without therapist or customer = 0).
   3. Run the migration, then deploy the new app straight away. The migration revokes direct
      status updates, so the old dashboard's status buttons fail until the new app is live.
      Public booking keeps working throughout, because `create_booking` and
      `get_availability` keep their existing parameters.
   4. As the owner: rename therapists, set their hours, review permissions.

## 3. Testing

**Database (pgTAP, `supabase/tests/`, run with `supabase test db` against local Supabase):**
- Overlap: two bookings for one therapist at the same/overlapping time fail; different
  therapists at the same time succeed; cancelled bookings don't block.
- Bed cap: with 2 beds and 3 free therapists, the third simultaneous booking fails; with one
  bed taken, a second therapist can still be booked at the same time.
- Working hours / time off: booking outside a therapist's hours or on leave fails.
- Every allowed and disallowed status transition, timing rules, cancel reason required.
- RLS: receptionist cannot write services/settings/profiles/therapists or read the full audit
  log; can with the matching permission; can never edit owners or permissions; nobody can
  update or delete `audit_log` or bookings.
- Audit rows exist with correct actor and before/after for each action type.
- `normalize_phone`: `0803 123 4567`, `+234 803 123 4567`, `2348031234567` are equal.
- Backfill on a fixture with existing bookings.

**Concurrency (script, `scripts/race-test.mjs`):** fire 10 parallel `create_booking` calls
for the last free therapist-slot; exactly one succeeds, the rest return `SLOT_FULL`.

**App:** `npm run lint`, `tsc --noEmit`, `npm run build`. Manual run-through of every flow in
USER_FLOWS.md as receptionist and as owner, on desktop and at 360 px.

## 4. Order of work and rough size

| Phase | Depends on | Size |
| --- | --- | --- |
| 1 Database | — | Large (core of the work) |
| 2 Server layer | 1 | Medium |
| 3 Dashboard UI | 2 | Large |
| 4 Notifications | 2 | Medium |
| 5 Guest requests | 1, 3 | Small |
| 6 Docs & rollout | all | Small |

Phases 4 and 5 can run in parallel with Phase 3 once Phase 2 is done.

## 5. Risks

| Risk | Mitigation |
| --- | --- |
| Backfill creates bad customer merges (two people sharing a phone) | Accept for v1 (matches PRD decision); the record's history shows all names used; merging/splitting is a later owner tool. |
| Migration fails half-way on live data | Single transaction; test on a copy first; backup. |
| Receptionists see "too much" via direct table reads (e.g. prices on bookings) | Bookings show price per appointment (needed at the desk); restrictions apply to aggregated financial reports, per PRD. |
| Email provider limits or outages | Every outcome is recorded and surfaced; manual handling path. |
| Timezone mistakes around midnight | All day boundaries computed in `spa_settings.timezone` in SQL; tests at 23:00/00:00 Lagos. |
