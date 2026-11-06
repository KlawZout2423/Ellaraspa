import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const sql = () =>
  fs.readFileSync(path.resolve(process.cwd(), "supabase/migrations/0010_therapists.sql"), "utf8");

test("0010 creates therapists with a case-insensitive unique name and no delete", () => {
  const s = sql();
  assert.ok(s.includes("create table if not exists public.therapists"));
  assert.ok(s.includes("therapists_name_uniq"));
  assert.ok(s.includes("lower(regexp_replace(trim(full_name), '\\s+', ' ', 'g'))"));
  assert.doesNotMatch(s, /grant[^;]*\b(insert|delete)\b[^;]*public\.therapists\b/i);
});

test("0010 stops a therapist being booked twice in one hour", () => {
  const s = sql();
  assert.ok(s.includes("bookings_therapist_hour_uniq"));
  assert.ok(s.includes("status not in ('cancelled', 'no_show')"));
  assert.ok(s.includes("when unique_violation then"));
  assert.ok(s.includes("THERAPIST_BUSY"));
});

test("0010 requires a therapist to check in or complete, and locks finished sessions", () => {
  const s = sql();
  for (const code of ["THERAPIST_REQUIRED", "SESSION_LOCKED", "THERAPIST_LOCKED", "CHECKIN_NOT_ALLOWED"]) {
    assert.ok(s.includes(code), `missing ${code}`);
  }
});

test("0010 lets the same switched-off therapist be re-saved", () => {
  const s = sql();
  assert.ok(s.includes("THERAPIST_INACTIVE"));
  assert.ok(s.includes("is distinct from"));
});

test("0010 replaces reschedule_booking so it reports a cleared therapist", () => {
  const s = sql();
  assert.ok(s.includes("drop function if exists public.reschedule_booking(uuid, timestamptz)"));
  assert.match(s, /reschedule_booking\(p_booking_id uuid, p_start_at timestamptz\)\s*returns boolean/);
});

test("0010 keeps bonus targets away from guests", () => {
  const s = sql();
  assert.ok(s.includes("create table if not exists public.bonus_targets"));
  assert.ok(s.includes("public.is_owner()"));
  assert.doesNotMatch(s, /grant[^;]*public\.bonus_targets[^;]*\banon\b/i);
});

test("0010 exposes the four functions to signed-in staff only", () => {
  const s = sql();
  for (const sig of [
    "add_therapist(text)",
    "assign_therapist(uuid, uuid)",
    "check_in_booking(uuid, uuid)",
    "reschedule_booking(uuid, timestamptz)",
  ]) {
    assert.ok(s.includes(`revoke execute on function public.${sig} from public, anon`), `revoke ${sig}`);
    assert.ok(s.includes(`grant execute on function public.${sig} to authenticated`), `grant ${sig}`);
  }
});

test("0010 lets reception only cancel a no-show, so it can't become a counted session", () => {
  assert.ok(sql().includes("old.status = 'no_show' and new.status <> 'cancelled'"));
});
