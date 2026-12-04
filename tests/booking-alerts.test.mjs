import test from "node:test";
import assert from "node:assert/strict";
import {
  ALERT_LIMIT,
  READ_LIMIT,
  addReadIds,
  countUnread,
  isPaidOnlineBooking,
  muteStorageKey,
  parseReadIds,
  readStorageKey,
  removeAlert,
  toBookingAlert,
  upsertAlert,
} from "../src/lib/booking-alert-rules.ts";

function row(overrides = {}) {
  return {
    id: "b1",
    reference: "EL-AAAA2222",
    customer_name: "Ama Mensah",
    service_name: "Massage Therapy",
    start_at: "2026-12-03T10:00:00Z",
    created_at: "2026-12-02T09:00:00Z",
    payment_paid_at: "2026-12-02T09:01:00Z",
    status: "confirmed",
    source: "online",
    payment_status: "paid",
    ...overrides,
  };
}

function alert(id, paidAt) {
  return { ...toBookingAlert(row({ id, payment_paid_at: paidAt })) };
}

test("Alerts - only a paid, confirmed online booking qualifies", () => {
  assert.equal(isPaidOnlineBooking(row()), true);
  assert.equal(isPaidOnlineBooking(row({ source: "staff" })), false);
  assert.equal(isPaidOnlineBooking(row({ status: "cancelled" })), false);
  assert.equal(isPaidOnlineBooking(row({ status: "arrived" })), false);
  assert.equal(isPaidOnlineBooking(row({ payment_status: "pending" })), false);
  assert.equal(isPaidOnlineBooking(row({ payment_status: "refunded" })), false);
  assert.equal(isPaidOnlineBooking(row({ payment_status: null })), false);
});

test("Alerts - a booking row becomes a small serialisable alert", () => {
  const alert = toBookingAlert(row());
  assert.deepStrictEqual(alert, {
    id: "b1",
    reference: "EL-AAAA2222",
    customerName: "Ama Mensah",
    serviceName: "Massage Therapy",
    startAt: "2026-12-03T10:00:00Z",
    paidAt: "2026-12-02T09:01:00Z",
  });
});

test("Alerts - without a paid timestamp the booking time is used", () => {
  assert.equal(toBookingAlert(row({ payment_paid_at: null })).paidAt, "2026-12-02T09:00:00Z");
});

test("Alerts - an alert is updated in place instead of duplicated", () => {
  const first = upsertAlert([], alert("a", "2026-12-02T09:00:00Z"));
  const second = upsertAlert(first, alert("a", "2026-12-02T10:00:00Z"));
  assert.equal(second.length, 1);
  assert.equal(second[0].paidAt, "2026-12-02T10:00:00Z");
});

test("Alerts - the newest payment comes first and the list is capped", () => {
  let list = [];
  for (let i = 0; i < ALERT_LIMIT + 5; i++) {
    list = upsertAlert(list, alert(`b${i}`, `2026-12-02T${String(9 + (i % 10)).padStart(2, "0")}:00:00Z`));
  }
  assert.equal(list.length, ALERT_LIMIT);
  assert.ok(Date.parse(list[0].paidAt) >= Date.parse(list[1].paidAt));
});

test("Alerts - a cancelled or refunded booking is removed", () => {
  const list = upsertAlert(upsertAlert([], alert("a", "2026-12-02T09:00:00Z")), alert("b", "2026-12-02T09:05:00Z"));
  assert.deepStrictEqual(removeAlert(list, "a").map((a) => a.id), ["b"]);
  assert.deepStrictEqual(removeAlert(list, "missing").map((a) => a.id), ["b", "a"]);
});

test("Alerts - unread is everything not in the read list", () => {
  const list = [alert("a", "2026-12-02T09:00:00Z"), alert("b", "2026-12-02T09:05:00Z"), alert("c", "2026-12-02T09:10:00Z")];
  assert.equal(countUnread(list, []), 3);
  assert.equal(countUnread(list, ["a", "c"]), 1);
  assert.equal(countUnread(list, ["a", "b", "c"]), 0);
});

test("Read ids - bad storage values become an empty list", () => {
  assert.deepStrictEqual(parseReadIds(null), []);
  assert.deepStrictEqual(parseReadIds(""), []);
  assert.deepStrictEqual(parseReadIds("not json"), []);
  assert.deepStrictEqual(parseReadIds('{"a":1}'), []);
  assert.deepStrictEqual(parseReadIds('["a",2,"","a","b",null]'), ["a", "b"]);
});

test("Read ids - only the most recent ones are kept", () => {
  const ids = Array.from({ length: READ_LIMIT + 10 }, (_, i) => `b${i}`);
  const parsed = parseReadIds(JSON.stringify(ids));
  assert.equal(parsed.length, READ_LIMIT);
  assert.equal(parsed[0], "b10");
  assert.equal(parsed.at(-1), `b${READ_LIMIT + 9}`);
});

test("Read ids - merging is a deduplicated union with the same cap", () => {
  assert.deepStrictEqual(addReadIds(["a", "b"], ["b", "c"]), ["a", "b", "c"]);
  const merged = addReadIds([], Array.from({ length: READ_LIMIT + 5 }, (_, i) => `b${i}`));
  assert.equal(merged.length, READ_LIMIT);
  assert.equal(merged.at(-1), `b${READ_LIMIT + 4}`);
});

test("Read ids - storage is scoped to the staff member", () => {
  assert.equal(readStorageKey("staff-1"), "elara:booking-alerts:read:v1:staff-1");
  assert.equal(muteStorageKey("staff-1"), "elara:booking-alerts:mute:v1:staff-1");
  assert.notEqual(readStorageKey("staff-1"), readStorageKey("staff-2"));
});
