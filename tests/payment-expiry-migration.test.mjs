import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const sql = () =>
  fs.readFileSync(path.resolve(process.cwd(), "supabase/migrations/0018_unpaid_booking_expiry.sql"), "utf8");

test("0018 expires abandoned online bookings stuck in none, pending or failed", () => {
  const s = sql();
  assert.match(s, /payment_status in \('none', 'pending', 'failed'\)/);
  assert.ok(s.includes("payment_required"), "only payment-required bookings expire");
  assert.ok(s.includes("source = 'online'"), "staff pay-at-spa bookings are untouched");
  assert.ok(s.includes("payment_paid_at is null"), "a paid booking can never be cancelled by expiry");
  assert.ok(s.includes("coalesce(payment_initiated_at, created_at)"), "no initiation time falls back to created_at");
  assert.ok(s.includes("interval '15 minutes'"), "keeps the existing 15-minute policy");
  assert.ok(s.includes("status = 'cancelled'"), "expiry frees the slot");
});

test("0018 makes expired terminal instead of a retry that cannot succeed", () => {
  const s = sql();
  assert.ok(s.includes("not in ('none', 'failed')"), "only a fresh or failed attempt may retry");
  assert.ok(!s.includes("not in ('none', 'failed', 'expired')"), "expired stays non-retryable");
});

test("0018 keeps paid, refunded and anomaly bookings out of the sweep", () => {
  const s = sql();
  for (const status of ["'paid'", "'refunded'", "'anomaly'"]) {
    assert.ok(!s.includes(`payment_status in ('none', 'pending', 'failed', ${status}`), `${status} must not expire`);
  }
});

test("0018 does not touch Hubtel callbacks, amounts, refunds or alerts", () => {
  const s = sql().toLowerCase();
  for (const forbidden of ["callback", "refund", "transaction status", "alert", "add column", "drop table"]) {
    assert.ok(!s.includes(forbidden), `must not contain ${forbidden}`);
  }
});

test("0018 is safe to re-run and keeps the service-role guards", () => {
  const s = sql();
  assert.equal((s.match(/create or replace function/g) ?? []).length, 2);
  assert.ok(s.includes("grant execute on function public.begin_booking_payment(text, text, numeric) to service_role"));
  assert.ok(s.includes("grant execute on function public.expire_unpaid_bookings() to service_role"));
});
