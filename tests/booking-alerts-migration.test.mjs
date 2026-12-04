import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const sql = () =>
  fs.readFileSync(path.resolve(process.cwd(), "supabase/migrations/0017_booking_alerts.sql"), "utf8");

test("0017 turns on realtime for bookings and indexes paid alerts", () => {
  const s = sql();
  assert.ok(s.includes("pg_publication"), "guards on the publication existing");
  assert.ok(s.includes("pg_publication_tables"), "guards on the table already being published");
  assert.ok(s.includes("supabase_realtime"));
  assert.ok(s.includes("alter publication supabase_realtime add table public.bookings"));
  assert.ok(s.includes("create index if not exists bookings_payment_paid_idx"));
  assert.ok(s.includes("where payment_status = 'paid'"));
});

test("0017 touches no schema, policy, grant, trigger or booking function", () => {
  const s = sql().toLowerCase();
  for (const forbidden of ["add column", "create policy", "drop policy", "create trigger", "grant ", "create or replace function"]) {
    assert.ok(!s.includes(forbidden), `must not contain ${forbidden}`);
  }
});
