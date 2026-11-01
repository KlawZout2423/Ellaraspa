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

test("slotsForDate hides times that belong to another day", async () => {
  const { slotsForDate } = await import("../src/lib/booking-days.ts");
  const loaded = { date: "2026-11-02", slots: [{ start: "2026-11-02T10:00:00.000Z", remaining: 1 }] };
  assert.equal(slotsForDate(null, "2026-11-02"), null);
  assert.equal(slotsForDate(loaded, "2026-11-03"), null);
  assert.deepEqual(slotsForDate(loaded, "2026-11-02"), loaded.slots);
});
