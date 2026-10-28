# Elara Spa — Product Requirements: Receptionist & Owner Operations

Status: agreed scope for the next build · Last updated: 2026-10-28

Companion documents: [USER_FLOWS.md](USER_FLOWS.md) (step-by-step flows) and
[IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) (how to build it, in order).

## 1. Purpose

Elara already takes online bookings and has a basic staff dashboard. This release turns the
dashboard into the tool the receptionist runs the day from, and draws a clear, server-enforced
line between what the **receptionist** can do (daily operations) and what the **owner** controls
(the business as a whole).

### Goals

1. The receptionist can run a full day — phone/walk-in bookings, check-ins, reschedules,
   cancellations, no-shows — without the owner.
2. A therapist can never be double-booked, and a slot disappears the moment it is taken.
3. Nothing important is silently lost: every booking change is recorded with who and when.
4. Permissions hold even if someone bypasses the UI.

### Non-goals (this release)

Payroll, inventory, loyalty programmes, online payments, advanced analytics, customer accounts
(guests keep booking without signing up), and building the SMS/WhatsApp integrations themselves.

## 2. Users and roles

| Role | Who | Responsibility |
| --- | --- | --- |
| **Guest** | Members of the public | Books online without an account; looks up their booking with reference + phone. |
| **Receptionist** | Front-desk staff (login required) | Daily operations: appointments, customers, check-in, notifications, daily summaries. |
| **Owner** | Business owner(s) (login required) | Everything the receptionist does, plus services, prices, staff, hours, settings, full reports, full audit history. |
| **Therapist** | Treatment staff | A **bookable resource** with a schedule. Therapists do not need a login in this release. |

There must always be at least one active owner (already enforced in the database).

## 3. Permissions

### 3.1 Permission matrix

| Feature | Receptionist | Owner |
| --- | --- | --- |
| View appointments (day / week / month) | Yes | Yes |
| Create bookings | Yes | Yes |
| Reschedule / cancel bookings | Yes | Yes |
| Check in, start, complete, mark no-show | Yes | Yes |
| View and edit customer details | Yes | Yes |
| View therapist schedules and availability | Yes | Yes |
| Manage services and prices | No by default (grantable) | Yes |
| Add / manage staff accounts and therapists | No by default (grantable) | Yes |
| Configure business hours and therapist working hours | No by default (grantable) | Yes |
| Change system settings and integrations | No (not grantable) | Yes |
| Reports | Operational only (no revenue) | Full, including revenue |
| Audit history | Per booking / per customer | Full log, filterable |
| Permanently delete appointments or audit records | No | No (no one can) |

"Grantable" permissions are switched on per receptionist by the owner from **Staff**:
`manage_services`, `manage_staff`, `manage_hours`. Receptionists can never create, edit or
deactivate an owner account, change an owner's security settings, or grant permissions.

### 3.2 Enforcement

Permissions are enforced in the database (row-level security and `security definer`
functions) and re-checked in server actions. Hiding a button is never the only guard. A
receptionist calling the API directly must get the same refusal as in the UI.

## 4. Functional requirements

### 4.1 Appointments

- **R-A1** View appointments by day (default), week and month. Each row shows: start–end time,
  customer name and phone, service, therapist, status, and actions.
- **R-A2** Create a booking for a phone, walk-in or message customer: choose service, date,
  time and therapist (or "any available"), then find or register the customer.
- **R-A3** Only slots that are genuinely free are offered (see §5, rule 1 and 2). When the
  preferred slot is taken, show the nearest free alternatives: same therapist at other times,
  and other therapists at the same time.
- **R-A4** Reschedule to a new time and/or therapist, under the same availability rules.
- **R-A5** Cancel with a **required reason** (picked from a list, plus optional note). The
  booking stays on record as cancelled.
- **R-A6** Move a booking through the status workflow in §5, rule 6.
- **R-A7** Assign or change the therapist on a booking that has not started.
- **R-A8** Bookings made online are flagged **New** until a staff member has opened or
  acknowledged them.
- **R-A9** From their booking page, a guest can **request** a cancellation or a different time
  (with an optional message). A request never changes the booking by itself: it appears in
  Needs attention, and staff approve it (cancel or reschedule) or decline it and contact the
  guest.

### 4.2 Customers

- **R-C1** Every booking is linked to a customer record. Guests are matched or created
  automatically by phone number; no account or password is involved.
- **R-C2** Search customers by phone (partial, any format: `0803…`, `+234 803…`) or name.
- **R-C3** Customer page: contact details, staff-only notes, full appointment history,
  counts of completed visits, cancellations and no-shows.
- **R-C4** Edit name, phone, email and notes. Changing a phone number to one that belongs to
  another customer is refused with a message (merging records is an owner task, later).
- **R-C5** Badges: **Returning** (2+ completed visits) and **Missed before** (any no-show).
- **R-C6** Notes are for service-relevant information (preferences, allergies, pressure).
  The UI reminds staff not to store unnecessary sensitive information.

### 4.3 Daily schedule and availability

- **R-S1** Today view, the dashboard home: today's appointments plus an "Upcoming" list for
  the next 7 days.
- **R-S2** Availability view: a grid of therapists × hours for a chosen day showing booked,
  free, and off-duty time.
- **R-S3** **Needs attention** panel listing:
  - confirmed bookings 15+ minutes past start and not checked in (late);
  - bookings still "checked in" or "in progress" more than 30 minutes after their end time;
  - new online bookings not yet acknowledged;
  - open guest requests to cancel or change a booking (R-A9);
  - failed notifications.

### 4.4 Notifications

- **R-N1** Confirmation on booking, and a reminder the day before, by email where configured.
  SMS and WhatsApp are designed as additional channels but configured separately later.
- **R-N2** Every attempt is recorded with channel, recipient, status (`sent`, `failed`,
  `skipped — not configured`) and the provider's error.
- **R-N3** The dashboard never says a message was sent unless the provider accepted it.
- **R-N4** Failed or skipped notifications appear in Needs attention with the customer's phone,
  so the receptionist can contact them manually and mark it **Handled manually**.
- **R-N5** Staff can resend a confirmation from the booking page.
- **R-N6** Schedule changes (reschedule, cancel by staff) trigger a notification to the
  customer where configured, and otherwise appear as a "contact customer" task.

### 4.5 Check-in and service progress

- **R-K1** One-tap **Check in** on today's list; shows the assigned therapist.
- **R-K2** **Start** (in progress) and **Complete** are available but optional — the spa can go
  straight from checked in to completed.
- **R-K3** **No-show** is available once the start time has passed and the customer has not
  checked in.
- **R-K4** Staff can attach an issue note to any appointment (e.g. "arrived 20 min late").

### 4.6 Reports

- **R-R1** Receptionist (operational): today's totals; counts of upcoming, completed,
  cancelled and no-show appointments; bookings created per day (online vs staff) for a chosen
  range; customer list with history. **No revenue figures.**
- **R-R2** Owner: all of the above plus revenue, service mix and the existing reports.

### 4.7 Audit log

- **R-L1** Record every important action: booking created, details changed, rescheduled,
  therapist changed, status changed, cancelled (with reason), customer edited, notification
  handled manually, permission changed, service/price changed, settings changed.
- **R-L2** Each entry stores: who (staff member, or "guest" for online actions), when, what
  changed (before → after).
- **R-L3** The log is append-only. No role, including owner, can edit or delete entries
  through the app or the API.
- **R-L4** Receptionists see the history of a booking and of a customer. Owners also see the
  full log with filters (staff member, action, date).

## 5. System rules

1. **No double-booking.** A therapist cannot hold two non-cancelled appointments whose times
   overlap. Enforced by a database constraint, not by application code alone.
2. **Availability updates immediately.** Availability is computed live from bookings; it is
   never cached. If two people take the same slot at once, one succeeds and the other is asked
   to choose another time.
3. **History is preserved.** Appointments are never deleted. Cancelling and status changes
   update the record and write to the audit log.
4. **Permissions are enforced on the server** (database + server actions).
5. **Every important action is logged** (§4.7).
6. **Controlled status workflow.** Allowed transitions only:

   | From | Allowed to |
   | --- | --- |
   | confirmed | checked_in, cancelled, no_show |
   | checked_in | in_progress, completed, no_show (owner only, to correct a mistake) |
   | in_progress | completed |
   | completed | — (final) |
   | cancelled | — (final) |
   | no_show | — (final; owner may revert to confirmed only to correct a mistake, logged) |

   Additional checks: `checked_in` only from 2 hours before start until the end time;
   `no_show` only after the start time; `cancelled` only before the appointment ends.
7. **Business hours are respected.** Default 9:00 AM – 10:00 PM, appointments one hour, on the
   hour, last start 9:00 PM. A booking must also fall inside the assigned therapist's working
   hours and not on their time off.
8. **Customer data stays protected.** Only signed-in, active staff can read customer contact
   details. The public site exposes only what a guest needs to see their own booking, and
   only with the reference (plus phone for lookups).

### Capacity model

Elara has **one treatment room with two beds**, so at most **two customers can be treated at
the same time**.

A slot is open when both of these are true:

1. a therapist who is on duty is free for the whole appointment, and
2. a bed is free (fewer than 2 appointments already overlap that time).

Booking one appointment never blocks the whole spa: the second bed stays bookable with another
therapist. The number of beds is a setting (default 2), so it can grow if the spa adds a room.

Service duration is stored per service (default 60 minutes) and used in the overlap rule, so
longer treatments can be introduced later. In this release all services are 60 minutes.

## 6. Receptionist dashboard

The dashboard should make daily work simple. Navigation for a receptionist:

| Item | Content |
| --- | --- |
| **Today** (home) | Needs attention panel, today's appointments table, upcoming bookings |
| **New booking** | Booking form for any customer |
| **Customers** | Search, customer records and history |
| **Availability** | Therapist × hour grid; day / week / month calendar |
| **Reports** | Operational summary (no revenue) |

Owner-only items (Services, Staff & therapists, Settings, Audit log, financial Reports) are
hidden for receptionists, and their pages and actions refuse access on the server.

Main appointments table:

| Column | Purpose |
| --- | --- |
| Time | Start and end |
| Customer | Name and phone (tap to call); badges Returning / Missed before |
| Service | Treatment booked |
| Therapist | Assigned staff member |
| Status | Current state, colour-coded |
| Actions | View, edit, reschedule, cancel, next status step |

The table must remain usable on a phone (stacked cards on narrow screens).

## 7. Release scope (MVP)

In: secure login and role-based access with grantable permissions; Today dashboard;
appointment calendar/list (day/week/month); create, edit, reschedule, cancel and update
appointments; customer records and search; therapists with working hours and time off;
therapist assignment and per-therapist availability; check-in, completion and no-show
tracking; guest cancel/change requests; email confirmations and reminders with recorded
outcomes; operational summaries;
audit log; server-side permission enforcement.

Later: SMS and WhatsApp channels, customer record merging, therapist logins and personal
schedules, variable service durations in the UI, payroll, inventory, loyalty, online
payments, advanced analytics.

## 8. Success criteria

- A receptionist completes a phone booking in under a minute.
- Two simultaneous attempts on the last free therapist-slot never both succeed (tested).
- A receptionist account cannot change prices, staff, hours or settings via UI or direct API
  calls (tested).
- Every booking shows a complete, accurate history.
- No notification is shown as sent when the provider rejected it.

## 9. Decisions taken where the brief was open

These defaults were chosen to unblock the build; change them here if the business wants
otherwise.

| Question | Decision |
| --- | --- |
| Do therapists log in? | No. Therapists are a separate list managed by the owner; a later release can link them to logins. |
| Do online guests choose a therapist? | No. The system assigns an available therapist; staff can change it. "Any therapist" stays the online default. |
| How many customers at once? | Two: one room with two beds. The existing "rooms" setting becomes "treatment beds", set to 2. |
| How are guests matched to customers? | By normalised phone number (Nigerian formats `0…` and `+234…` treated as the same). |
| How is a "new" online booking cleared? | Opening it or pressing Acknowledge. |
| What can receptionists see in reports? | Counts and activity, no money. |
| Can cancelled bookings be reopened? | No; book again. (Unchanged from today.) |
