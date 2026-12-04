import test from "node:test";
import assert from "node:assert/strict";
import { corporateOfferSchema, normalizeCorporateCode } from "../src/lib/corporate-rules.ts";

test("normalizeCorporateCode trims and uppercases", () => {
  assert.equal(normalizeCorporateCode("  vra20 "), "VRA20");
});

test("corporateOfferSchema accepts valid percentage and fixed offers", () => {
  const pct = corporateOfferSchema.safeParse({
    companyName: "Volta River Authority",
    code: "vra-15",
    discountType: "percent",
    discountValue: "15",
    maxRedemptions: "50",
    expiresAt: "2026-12-31",
    active: true,
  });
  assert.equal(pct.success, true);
  assert.equal(pct.data.code, "VRA-15");
  assert.equal(pct.data.maxRedemptions, 50);

  const fixed = corporateOfferSchema.safeParse({
    companyName: "Ghana Grid",
    code: "GRID50",
    discountType: "fixed",
    discountValue: "50",
    maxRedemptions: "",
    expiresAt: "",
    active: true,
  });
  assert.equal(fixed.success, true);
  assert.equal(fixed.data.maxRedemptions, null);
  assert.equal(fixed.data.expiresAt, null);
});

test("corporateOfferSchema rejects 100%+ percent, zero/negative values, and bad codes", () => {
  assert.equal(
    corporateOfferSchema.safeParse({
      companyName: "Test Co",
      code: "FREE100",
      discountType: "percent",
      discountValue: "100",
    }).success,
    false,
  );
  assert.equal(
    corporateOfferSchema.safeParse({
      companyName: "Test Co",
      code: "ZERO",
      discountType: "fixed",
      discountValue: "0",
    }).success,
    false,
  );
  assert.equal(
    corporateOfferSchema.safeParse({
      companyName: "Test Co",
      code: "BAD CODE!",
      discountType: "fixed",
      discountValue: "20",
    }).success,
    false,
  );
});
