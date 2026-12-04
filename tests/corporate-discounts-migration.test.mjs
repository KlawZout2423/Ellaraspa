import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const sql = () =>
  fs.readFileSync(path.resolve(process.cwd(), "supabase/migrations/0020_corporate_discounts.sql"), "utf8");

test("0020 creates owner-only corporate_offers without delete", () => {
  const s = sql();
  assert.ok(s.includes("create table if not exists public.corporate_offers"));
  assert.ok(s.includes("enable row level security"));
  assert.ok(s.includes("for select using (public.is_owner())"));
  assert.ok(s.includes("for insert with check (public.is_owner())"));
  assert.ok(s.includes("for update using (public.is_owner())"));
  assert.ok(!s.toLowerCase().includes("for delete"), "offers are deactivated, never deleted");
});

test("0020 adds booking snapshot columns and shares one discount formula under row lock", () => {
  const s = sql();
  for (const col of [
    "original_price",
    "discount_amount",
    "corporate_offer_id",
    "corporate_code",
    "corporate_company",
  ]) {
    assert.ok(s.includes(col), `missing booking column ${col}`);
  }
  assert.ok(s.includes("resolve_corporate_discount"));
  assert.ok(s.includes("for update"), "create_booking must lock the offer row");
  assert.ok(s.includes("DISCOUNT_EXPIRED"));
  assert.ok(s.includes("DISCOUNT_LIMIT_REACHED"));
  assert.ok(s.includes("DISCOUNT_ALREADY_USED"));
  assert.ok(s.includes("DISCOUNT_ZERO_OR_NEGATIVE"));
  assert.ok(s.includes("right(b.phone_digits, 9) = v_phone"));
});

test("0020 drops the 7-arg create_booking overload and grants public RPC access", () => {
  const s = sql();
  assert.ok(
    s.includes("drop function if exists public.create_booking(uuid, timestamptz, text, text, text, text, text)"),
  );
  assert.ok(s.includes("grant execute on function public.preview_corporate_discount(uuid, text, text) to anon, authenticated"));
  assert.ok(
    s.includes("grant execute on function public.create_booking(uuid, timestamptz, text, text, text, text, text, text) to anon, authenticated"),
  );
  assert.ok(s.includes("revoke all on function public.resolve_corporate_discount"));
});
