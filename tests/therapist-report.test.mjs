import test from "node:test";
import assert from "node:assert/strict";
import { isMonthString, monthRange, shiftMonth, tallyTherapists } from "../src/lib/therapist-report.ts";

const AMA = { id: "t1", full_name: "Ama", active: true, sort_order: 0, created_by: null, created_at: "2026-11-01T00:00:00Z" };
const ESI = { id: "t2", full_name: "Esi", active: true, sort_order: 0, created_by: null, created_at: "2026-11-01T00:00:00Z" };
const KOFI = { id: "t3", full_name: "Kofi", active: false, sort_order: 0, created_by: null, created_at: "2026-11-01T00:00:00Z" };
const THERAPISTS = [AMA, ESI, KOFI];
const NO_TARGETS = { sessions_per_month: null, days_per_month: null };

function session(overrides = {}) {
  return { therapist_id: "t1", start_at: "2026-11-06T09:00:00Z", price: 150, status: "completed", ...overrides };
}
const rowFor = (result, name) => result.rows.find((r) => r.name === name);

test("monthRange covers a whole Accra month", () => {
  assert.deepEqual(monthRange("2026-11", "Africa/Accra"), ["2026-11-01T00:00:00.000Z", "2026-12-01T00:00:00.000Z"]);
});

test("monthRange follows a timezone ahead of UTC", () => {
  assert.equal(monthRange("2026-11", "Africa/Lagos")[1], "2026-11-30T23:00:00.000Z");
});

test("shiftMonth crosses years", () => {
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  assert.equal(shiftMonth("2026-01", -1), "2025-12");
});

test("isMonthString rejects month 13 and day strings", () => {
  assert.equal(isMonthString("2026-13"), false);
  assert.equal(isMonthString("2026-11-06"), false);
  assert.equal(isMonthString("2026-11"), true);
});

test("only completed sessions count", () => {
  const bookings = ["completed", "cancelled", "no_show", "confirmed", "arrived"].map((status) => session({ status }));
  assert.equal(rowFor(tallyTherapists(bookings, THERAPISTS, NO_TARGETS, "Africa/Accra"), "Ama").sessions, 1);
});

test("several sessions on one day count as one day", () => {
  const bookings = [
    session({ start_at: "2026-11-06T09:00:00Z" }),
    session({ start_at: "2026-11-06T10:00:00Z" }),
    session({ start_at: "2026-11-07T09:00:00Z" }),
  ];
  const ama = rowFor(tallyTherapists(bookings, THERAPISTS, NO_TARGETS, "Africa/Accra"), "Ama");
  assert.equal(ama.sessions, 3);
  assert.equal(ama.days, 2);
});

test("days follow the spa's timezone", () => {
  const bookings = [session({ start_at: "2026-11-06T23:30:00Z" }), session({ start_at: "2026-11-07T08:00:00Z" })];
  assert.equal(rowFor(tallyTherapists(bookings, THERAPISTS, NO_TARGETS, "Africa/Lagos"), "Ama").days, 1);
});

test("takings add up string prices", () => {
  const bookings = [session({ price: "150.00" }), session({ price: 200, start_at: "2026-11-06T10:00:00Z" })];
  assert.equal(rowFor(tallyTherapists(bookings, THERAPISTS, NO_TARGETS, "Africa/Accra"), "Ama").takings, 350);
});

test("targets mark who hit them", () => {
  const bookings = [session({ start_at: "2026-11-06T09:00:00Z" }), session({ start_at: "2026-11-07T09:00:00Z" })];
  const ama = rowFor(
    tallyTherapists(bookings, THERAPISTS, { sessions_per_month: 2, days_per_month: 3 }, "Africa/Accra"),
    "Ama",
  );
  assert.equal(ama.sessionsHit, true);
  assert.equal(ama.daysHit, false);
});

test("no targets means no marks", () => {
  const ama = rowFor(tallyTherapists([session()], THERAPISTS, NO_TARGETS, "Africa/Accra"), "Ama");
  assert.equal(ama.sessionsHit, null);
  assert.equal(ama.daysHit, null);
});

test("an empty month still lists active therapists with zeros", () => {
  const result = tallyTherapists([], THERAPISTS, NO_TARGETS, "Africa/Accra");
  assert.deepEqual(
    result.rows.map((r) => [r.name, r.sessions, r.days, r.takings]),
    [
      ["Ama", 0, 0, 0],
      ["Esi", 0, 0, 0],
    ],
  );
  assert.equal(result.unassigned, 0);
});

test("a switched-off therapist with sessions is still listed", () => {
  const kofi = rowFor(tallyTherapists([session({ therapist_id: "t3" })], THERAPISTS, NO_TARGETS, "Africa/Accra"), "Kofi");
  assert.ok(kofi);
  assert.equal(kofi.active, false);
});

test("sessions with no therapist are counted separately", () => {
  const bookings = [session({ therapist_id: null }), session({ therapist_id: null, start_at: "2026-11-06T10:00:00Z" })];
  assert.equal(tallyTherapists(bookings, THERAPISTS, NO_TARGETS, "Africa/Accra").unassigned, 2);
});

test("busiest therapist comes first", () => {
  const bookings = [
    session({ therapist_id: "t2", start_at: "2026-11-06T09:00:00Z" }),
    session({ therapist_id: "t2", start_at: "2026-11-06T10:00:00Z" }),
    session({ therapist_id: "t1" }),
  ];
  assert.equal(tallyTherapists(bookings, THERAPISTS, NO_TARGETS, "Africa/Accra").rows[0].name, "Esi");
});
