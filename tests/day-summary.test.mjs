import test from "node:test";
import assert from "node:assert/strict";
import { daySummary, openSlotsNote } from "../src/lib/day-summary.ts";

const day = [
  { status: "confirmed", price: "250.00" },
  { status: "arrived", price: 180 },
  { status: "completed", price: "150" },
  { status: "no_show", price: 287 },
  { status: "cancelled", price: 100 },
];

test("day summary - a no-show is neither a visit nor money coming in", () => {
  const s = daySummary(day);
  assert.equal(s.visits, 3);
  assert.equal(s.revenue, 580);
  assert.equal(s.noShows, 1);
});

test("day summary - counts finished sessions and guests in the spa", () => {
  const s = daySummary(day);
  assert.equal(s.completed, 1);
  assert.equal(s.inSpa, 1);
});

test("day summary - an empty day is all zeros", () => {
  assert.deepEqual(daySummary([]), { visits: 0, revenue: 0, completed: 0, inSpa: 0, noShows: 0 });
});

test("open slots - today says what is left today", () => {
  assert.equal(openSlotsNote(3, "2026-11-12", "2026-11-12"), "3 open slots left today");
  assert.equal(openSlotsNote(1, "2026-11-12", "2026-11-12"), "1 open slot left today");
});

test("open slots - another day doesn't say today", () => {
  assert.equal(openSlotsNote(26, "2026-11-13", "2026-11-12"), "26 open slots");
  assert.equal(openSlotsNote(1, "2026-11-20", "2026-11-12"), "1 open slot");
});

test("open slots - a past day says it has passed", () => {
  assert.equal(openSlotsNote(0, "2026-11-11", "2026-11-12"), "This day has passed");
});
