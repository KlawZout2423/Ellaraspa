import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const sql = () =>
  fs.readFileSync(path.resolve(process.cwd(), "supabase/migrations/0019_checkout_recovery.sql"), "utf8");

test("0019 stores payment_checkout_url and clears it on a fresh attempt", () => {
  const s = sql();
  assert.ok(s.includes("add column if not exists payment_checkout_url text"));
  assert.ok(s.includes("payment_checkout_url = null"));
  assert.ok(s.includes("p_checkout_url text default null"));
});

test("0019 preserves service_role-only execution and does not touch corporate discounts", () => {
  const s = sql();
  assert.ok(s.includes("grant execute on function public.begin_booking_payment(text, text, numeric) to service_role"));
  assert.ok(s.includes("grant execute on function public.record_booking_checkout(text, text, text) to service_role"));
  assert.ok(!s.toLowerCase().includes("corporate_offer"));
});
