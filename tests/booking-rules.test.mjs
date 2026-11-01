import test from "node:test";
import assert from "node:assert/strict";
import { bookingSchema, publicBookingSchema } from "../src/lib/booking-rules.ts";

const base = {
  serviceId: "29f47a86-5de0-4952-9705-f565beda6cb1",
  startAt: "2026-11-02T10:00:00.000Z",
  name: "Ama",
  phone: "+233 24 850 2367",
  email: "",
  notes: "",
};

test("a first name alone is accepted", () => assert.ok(bookingSchema.safeParse(base).success));

test("a one-letter name is refused with a clear message", () => {
  const r = bookingSchema.safeParse({ ...base, name: "A" });
  assert.equal(r.success, false);
  assert.equal(r.error.issues[0].message, "Please enter your name.");
});

test("public bookings need the terms tick", () => {
  const msg = "Please agree to the Terms & Conditions to continue.";
  for (const extra of [{}, { acceptedTerms: false }]) {
    const r = publicBookingSchema.safeParse({ ...base, ...extra });
    assert.equal(r.success, false);
    assert.ok(r.error.issues.some((i) => i.message === msg));
  }
  assert.ok(publicBookingSchema.safeParse({ ...base, acceptedTerms: true }).success);
});
