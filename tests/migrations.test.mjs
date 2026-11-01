import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const sql = () =>
  fs.readFileSync(path.resolve(process.cwd(), "supabase/migrations/0008_booking_terms.sql"), "utf8");

test("0008 adds the agreement columns and replaces create_booking", () => {
  const s = sql();
  assert.ok(s.includes("add column if not exists terms_accepted_at"));
  assert.ok(s.includes("add column if not exists terms_version"));
  assert.ok(s.includes("drop function if exists public.create_booking(uuid, timestamptz, text, text, text, text)"));
  assert.ok(s.includes("TERMS_REQUIRED"));
  assert.ok(
    s.includes(
      "grant execute on function public.create_booking(uuid, timestamptz, text, text, text, text, text) to anon, authenticated",
    ),
  );
});
