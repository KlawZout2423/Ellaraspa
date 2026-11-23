import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const sql = () =>
  fs.readFileSync(path.resolve(process.cwd(), "supabase/migrations/0013_phone_limit_digits.sql"), "utf8");

test("0013 counts a guest's upcoming bookings by the last 9 digits of their phone", () => {
  const s = sql();
  assert.ok(s.includes("right(regexp_replace(v_phone, '\\D', '', 'g'), 9)"));
  assert.ok(s.includes("right(phone_digits, 9) = v_phone_key"));
  assert.doesNotMatch(s, /customer_phone = v_phone/);
});

test("0013 keeps create_booking's signature, so the grants stay as they are", () => {
  const s = sql();
  assert.match(
    s,
    /create or replace function public\.create_booking\(\s*p_service_id uuid,\s*p_start_at timestamptz,\s*p_customer_name text,\s*p_customer_phone text,\s*p_customer_email text default null,\s*p_notes text default null,\s*p_terms_version text default null\s*\)/,
  );
  assert.doesNotMatch(s, /drop function/i);
  for (const code of ["SERVICE_UNAVAILABLE", "TERMS_REQUIRED", "INVALID_DETAILS", "TOO_MANY_BOOKINGS"]) {
    assert.ok(s.includes(code), `missing ${code}`);
  }
});
