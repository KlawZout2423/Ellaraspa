import test from "node:test";
import assert from "node:assert/strict";
import { bookingSchema } from "../src/lib/booking-rules.ts";
import { isValidGhanaPhone, normalizeGhanaPhone, sanitizePhoneInput } from "../src/lib/phone.ts";

test("sanitizePhoneInput strips letters and invalid symbols while keeping formatting", () => {
  assert.equal(sanitizePhoneInput("024abc850-2367!"), "024850-2367");
  assert.equal(sanitizePhoneInput("+233 (24) 850 2367"), "+233 (24) 850 2367");
});

test("normalizeGhanaPhone accepts valid Ghanaian numbers and normalises to 10-digit local format", () => {
  assert.equal(normalizeGhanaPhone("0248502367"), "0248502367");
  assert.equal(normalizeGhanaPhone("024 850 2367"), "0248502367");
  assert.equal(normalizeGhanaPhone("+233 24 850 2367"), "0248502367");
  assert.equal(normalizeGhanaPhone("233207143662"), "0207143662");
  assert.equal(normalizeGhanaPhone("00233551234567"), "0551234567");
  assert.equal(normalizeGhanaPhone("+233 (0)24 850 2367"), "0248502367");
  assert.equal(normalizeGhanaPhone("0302123456"), "0302123456");
});

test("normalizeGhanaPhone rejects alphabets, foreign numbers, wrong prefixes, and wrong lengths", () => {
  for (const bad of [
    "",
    "024abc2367",
    "abcdefghij",
    "123",
    "024850236",
    "02485023678",
    "0123456789",
    "0991234567",
    "+234 800 000 0000",
    "+1 555 123 4567",
    "24+2338502367",
  ]) {
    assert.equal(normalizeGhanaPhone(bad), null, `expected ${bad} to be rejected`);
    assert.equal(isValidGhanaPhone(bad), false);
  }
});

test("bookingSchema normalises valid Ghanaian phone and rejects invalid ones", () => {
  const valid = bookingSchema.safeParse({
    serviceId: "29f47a86-5de0-4952-9705-f565beda6cb1",
    startAt: "2026-11-02T10:00:00.000Z",
    name: "Ama",
    phone: "+233 24 850 2367",
    email: "",
    notes: "",
  });
  assert.equal(valid.success, true);
  assert.equal(valid.data.phone, "0248502367");

  const invalid = bookingSchema.safeParse({
    serviceId: "29f47a86-5de0-4952-9705-f565beda6cb1",
    startAt: "2026-11-02T10:00:00.000Z",
    name: "Ama",
    phone: "0123456789",
    email: "",
    notes: "",
  });
  assert.equal(invalid.success, false);
  assert.match(invalid.error.issues[0].message, /Ghanaian phone number/i);
});
