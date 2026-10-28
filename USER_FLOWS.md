# Elara Spa — User Flows: Receptionist & Owner Operations

Each flow lists the trigger, the steps, what the system does, and the failure cases that must
be handled. Requirement IDs (R-…) refer to [PRD.md](PRD.md). "Staff" means receptionist or
owner.

Every flow that changes a booking, customer or setting writes an audit entry (PRD §4.7). This
is not repeated in each flow.

---

## Daily operations

### F1. Start of day

**Who:** receptionist · **Where:** Dashboard → Today

1. Signs in at `/login`; lands on **Today**.
2. Reads **Needs attention** first: new online bookings, guest requests, failed notifications,
   late arrivals from earlier.
3. Scans today's table (time, customer, service, therapist, status).
4. Opens **Availability** to see which therapists are on and where the gaps are.

**System:** Today shows only today in the spa's timezone (Africa/Lagos). Counts at the top:
total, checked in, completed, no-shows, still to come.

---

### F2. Phone or message booking

**Who:** staff · **Where:** New booking

1. Asks what treatment and when; picks the **service** and **date**.
2. System shows free times. Each time shows how many therapists are free, or the specific
   therapist's free times if one was requested.
3. Picks a **time** and **therapist** (or "Any available").
4. Types the customer's **phone number**. The system looks it up:
   - **Match found:** shows name, email, badges (Returning / Missed before), last visit and
     notes. Staff confirm or correct the details.
   - **No match:** staff enter name (required) and email (optional); a new customer is created
     with the booking.
5. Optional booking note (e.g. "prefers light pressure").
6. **Confirm booking.** Shows the reference and the confirmation status: "Email sent",
   "No email address", "Email not configured", or "Email failed — tell the customer by phone".
7. Reads the reference to the customer.

**Failure cases**

| Situation | System response |
| --- | --- |
| Slot taken while staff were on the phone | "That time was just taken." Shows alternatives (same time, other therapist; nearby times, same therapist). Nothing is saved. |
| Therapist is off or on leave that day | Therapist not offered for that date. |
| Time outside business hours or in the past | Not offered; refused by the server if forced. |
| Phone matches a customer but caller gives a different name | Staff choose: book under the existing record (and update the name) or stop and check. Never create a second customer with the same phone. |
| Both beds in use though a therapist is free | Slot shown as unavailable ("Both beds booked"). |

---

### F3. Walk-in

Same as F2 with the date preset to today and only the remaining slots of today shown. If the
customer will be treated now, staff press **Check in** straight after booking (F6).

---

### F4. Customer can't have their preferred slot

1. In F2 step 2, the preferred time is unavailable.
2. System offers:
   - the **same time with another therapist**;
   - the **nearest free times with the preferred therapist** (same day, then next days);
   - the first free slot on the next 3 days.
3. Staff pick one and continue F2 from step 4.

---

### F5. Handling new online bookings

**Trigger:** a guest books on the website.

1. The booking appears in **Needs attention → New online bookings** and as **New** in the
   table.
2. Staff open it (this acknowledges it) or press **Acknowledge** in the panel.
3. Staff check the confirmation status. If the email failed or the guest gave no email and
   the spa wants to confirm, staff call or message and press **Mark contacted**.

---

### F6. Arrival and check-in

**Who:** receptionist · **Where:** Today

1. Customer arrives; staff find them in today's list (or search by phone).
2. Press **Check in**. Status → `checked_in`; arrival time recorded.
3. The assigned therapist is shown prominently so staff can call them. If that therapist is
   unavailable, staff use **Change therapist** (only free therapists are offered).
4. Optional: **Start** when the treatment begins (→ `in_progress`).
5. After the session: **Complete** (→ `completed`), from either checked in or in progress.

**Rules:** check-in is allowed from 2 hours before start until the end time. Buttons only show
the next allowed steps (PRD §5 rule 6).

---

### F7. Late arrival and no-show

1. 15 minutes after start with no check-in, the booking appears under **Needs attention →
   Late**.
2. Staff call the customer (phone is shown with a tap-to-call link).
3. Outcome:
   - **Customer arrives:** Check in as normal; optionally add an issue note ("arrived 20 min
     late").
   - **Customer won't come:** **No-show**. Requires the start time to have passed. The
     customer's record gets the **Missed before** badge.
   - **Customer wants another time:** Reschedule (F8) if the start time has not passed;
     otherwise mark no-show and create a new booking.

---

### F8. Reschedule

**Trigger:** customer calls, guest request (F10) or spa-side change.

1. Open the booking → **Reschedule**.
2. Pick a new date/time and therapist; only free combinations are offered.
3. **Save.** The booking keeps its reference; the old and new time are logged.
4. The customer is notified where configured. If not sent, a **Contact customer** task appears
   in Needs attention.

**Allowed only** while the booking is `confirmed`. Checked-in, completed, cancelled and
no-show bookings cannot be moved.

---

### F9. Cancel

1. Open the booking → **Cancel**.
2. Choose a **reason** (required): Customer request · Customer unwell · Spa schedule change ·
   Therapist unavailable · Duplicate booking · Other (note required).
3. Confirm. Status → `cancelled`; the slot is free immediately; the booking remains visible
   (filter "Cancelled").
4. Customer notified where configured; otherwise a Contact customer task.

There is no delete. A mistaken booking is cancelled with reason "Duplicate booking" or
"Other".

---

### F10. Guest request to cancel or change

**Who:** guest, then staff

1. Guest opens **My booking** (reference + phone) → **Request to cancel** or **Request
   another time** (with preferred days/times in a short message).
2. Guest sees: "Request sent. The spa will contact you to confirm. Your booking stands until
   then."
3. Request appears under **Needs attention → Guest requests**.
4. Staff either:
   - **Approve cancel** → runs F9 with reason "Customer request";
   - **Reschedule** → runs F8, then the request is closed;
   - **Decline** with a note (e.g. "too late to change, spoke to guest").
5. Requests can't be made for bookings that have started, ended or are already cancelled.

---

### F11. Find and update a returning customer

1. **Customers** → search by phone (any format, partial) or name.
2. Open the record: contact details, notes, badges, visit history with statuses, and the
   record's change history.
3. **Edit** name, phone, email or notes → Save.
4. If the new phone already belongs to another customer, the save is refused: "This phone
   belongs to {name}. Ask the owner to merge the records."
5. From the record, **New booking** opens F2 with the customer pre-filled.

---

### F12. Failed notification

1. A notification fails or is skipped (no provider configured, no email, provider error).
2. It appears in **Needs attention → Messages not delivered** with the booking, customer,
   channel and the reason.
3. Staff contact the customer by phone or WhatsApp from their own phone and press **Handled
   manually** (optional note), or **Retry** if the issue was temporary.
4. The booking page shows each message's true status. "Sent" is shown only when the provider
   accepted it.

---

### F13. Daily operational summary

**Who:** receptionist (operational view) · **Where:** Reports

1. Picks a date or range (default today).
2. Sees: total appointments, completed, cancelled (by reason), no-shows, still to come, and
   bookings created per day (online vs staff).
3. No revenue figures for receptionists; owners see the same view plus money.

---

## Owner flows

### F14. Grant a receptionist extra permissions

1. **Staff** → open a receptionist → toggle **Manage services & prices**, **Manage staff &
   therapists** or **Manage hours**.
2. Saved immediately and logged. The receptionist sees the new menu items after their next page
   load.
3. Owners can't grant "system settings" to receptionists, and receptionists with
   `manage_staff` still can't create, edit or deactivate owners or change permissions.

---

### F15. Manage therapists and working hours

1. **Staff → Therapists** → **Add therapist** (name, active). All therapists can perform all
   services in this release.
2. Set **weekly working hours** per day (default = business hours; a day can be off).
3. Add **time off** (date range, optional reason).
4. If time off or reduced hours conflict with existing bookings, the system lists them and
   asks the owner to reassign or reschedule each one before saving. It never silently drops
   bookings.
5. Deactivating a therapist is refused while they have upcoming bookings; the list of those
   bookings is shown.

---

### F16. Change business hours

1. **Settings → Hours** → change opening/closing time.
2. If bookings exist outside the new hours, they are listed; the owner must reschedule or
   cancel them first, or set the change to start from a later date.

---

### F17. Review the audit log

1. **Audit log** → filter by staff member, action type, booking reference, customer or date.
2. Each entry: when, who, what, before → after.
3. Read-only. Nothing can be edited or deleted.

---

## Access refusals (all flows)

| Attempt | Result |
| --- | --- |
| Receptionist opens an owner page by URL | Redirected to Today with "That area is for the owner." |
| Receptionist calls an owner action directly | Refused by the server; nothing changes. |
| Deactivated staff member's session is still open | The next request signs them out. |
| Status change not in the workflow (e.g. cancelled → completed) | Refused: "This booking is cancelled and can't be completed." |
