import test from "node:test";
import assert from "node:assert/strict";
import {
  isDateString,
  todayIn,
  addDays,
  zonedToUtc,
  dayRange,
  formatHour,
  formatDate,
  formatTime,
  localHourOf,
} from "../src/lib/time.ts";

test("Date Validation - isDateString", () => {
  assert.strictEqual(isDateString("2026-10-28"), true);
  assert.strictEqual(isDateString("2026-13-01"), false);
  assert.strictEqual(isDateString("not-a-date"), false);
  assert.strictEqual(isDateString(""), false);
  assert.strictEqual(isDateString(null), false);
  assert.strictEqual(isDateString(undefined), false);
});

test("Date Arithmetic - addDays", () => {
  assert.strictEqual(addDays("2026-10-28", 1), "2026-10-29");
  assert.strictEqual(addDays("2026-10-31", 1), "2026-11-01");
  assert.strictEqual(addDays("2026-10-28", -1), "2026-10-27");
  assert.strictEqual(addDays("2026-01-01", -1), "2025-12-31");
  assert.strictEqual(addDays("2026-10-28", 0), "2026-10-28");
});

test("Timezone Accuracy - Africa/Accra (GMT / UTC+0)", () => {
  const tz = "Africa/Accra";
  const date = "2026-10-28";
  
  // 10:00 AM in Accra is 10:00 UTC
  const utcDate = zonedToUtc(date, 10, tz);
  assert.strictEqual(utcDate.toISOString(), "2026-10-28T10:00:00.000Z");

  // Day range for database queries
  const [start, end] = dayRange(date, tz);
  assert.strictEqual(start, "2026-10-28T00:00:00.000Z");
  assert.strictEqual(end, "2026-10-29T00:00:00.000Z");
});

test("Hour Formatting - formatHour", () => {
  assert.strictEqual(formatHour(9), "9:00 am");
  assert.strictEqual(formatHour(12), "12:00 pm");
  assert.strictEqual(formatHour(13), "1:00 pm");
  assert.strictEqual(formatHour(21), "9:00 pm");
  assert.strictEqual(formatHour(22), "10:00 pm");
  assert.strictEqual(formatHour(0), "12:00 am");
});

test("Local Hour of ISO String - localHourOf", () => {
  const iso = "2026-10-28T14:00:00.000Z";
  assert.strictEqual(localHourOf(iso, "Africa/Accra"), 14);
});
