import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { bookingSchema } from "../src/lib/booking-rules.ts";

const sql = () =>
  fs.readFileSync(path.resolve(process.cwd(), "supabase/migrations/0021_staff_package_bookings.sql"), "utf8");

test("0021 adds package_id and restricts create_staff_package_booking to authenticated staff", () => {
  const s = sql();
  assert.ok(s.includes("add column if not exists package_id uuid references public.packages(id)"));
  assert.ok(s.includes("if not public.is_staff() then"));
  assert.ok(s.includes("set search_path = pg_catalog, public"));
  assert.ok(s.includes("revoke all on function public.create_staff_package_booking"));
  assert.ok(s.includes("grant execute on function public.create_staff_package_booking"));
  assert.ok(s.includes("to authenticated"));
});

test("bookingSchema accepts package kind for staff bookings", () => {
  const res = bookingSchema.safeParse({
    serviceId: "29f47a86-5de0-4952-9705-f565beda6cb1",
    kind: "package",
    startAt: "2026-11-02T10:00:00.000Z",
    name: "Ama",
    phone: "024 850 2367",
    email: "",
    notes: "",
  });
  assert.equal(res.success, true);
  assert.equal(res.data.kind, "package");
  assert.equal(res.data.phone, "0248502367");
});
