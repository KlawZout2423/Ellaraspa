import test from "node:test";
import assert from "node:assert/strict";
import { formatMoney, formatPrice, friendlyError, paymentLabel, paymentStyle, STATUS_LABEL, STATUS_STYLE } from "../src/lib/format.ts";

test("Customer prices - a service with no price yet asks the customer to enquire", () => {
  assert.strictEqual(formatPrice(0, "GHS"), "Ask for price");
});

test("Customer prices - a real price shows as money", () => {
  assert.strictEqual(formatPrice(350, "GHS"), "GH₵350");
});

test("Currency Formatting - Ghanaian Cedi (GHS)", () => {
  assert.strictEqual(formatMoney(500, "GHS"), "GH₵500");
  assert.strictEqual(formatMoney(750, "GHS"), "GH₵750");
  assert.strictEqual(formatMoney(0, "GHS"), "GH₵0");
  assert.strictEqual(formatMoney(1250, "GHS"), "GH₵1,250");
});

test("Currency Formatting - Fallbacks (NGN and USD)", () => {
  const ngn = formatMoney(25000, "NGN");
  assert.ok(ngn.includes("25,000"), `Expected 25,000 in NGN formatting, got ${ngn}`);
  const usd = formatMoney(100, "USD");
  assert.strictEqual(usd, "$100");
});

test("Error Code Mapper - Database friendlyError", () => {
  assert.strictEqual(
    friendlyError({ message: "SLOT_FULL" }),
    "Sorry, that time has just been booked. Please choose another time."
  );
  assert.strictEqual(
    friendlyError({ message: "error: SLOT_IN_PAST occurred" }),
    "That time has already passed. Please choose a later time."
  );
  assert.strictEqual(
    friendlyError({ message: "TRIGGER: TOO_MANY_BOOKINGS" }),
    "This phone number already has several upcoming bookings. Please call us to book more."
  );
  assert.strictEqual(
    friendlyError({ message: "TERMS_REQUIRED" }),
    "Please agree to the Terms & Conditions to continue."
  );
  assert.strictEqual(
    friendlyError({ message: "LAST_OWNER" }),
    "The spa needs at least one active owner."
  );
  assert.strictEqual(
    friendlyError({ message: "BOOKING_NOT_FOUND" }),
    "Booking not found."
  );
  assert.strictEqual(
    friendlyError({ message: "FEEDBACK_EXISTS" }),
    "Thank you, we already have your feedback for this visit."
  );
  assert.strictEqual(
    friendlyError(null),
    "Something went wrong. Please try again."
  );
});

test("Error Code Mapper - payment errors are actionable", () => {
  assert.match(friendlyError({ message: "HUBTEL_NOT_CONFIGURED" }), /call us to book/i);
  assert.match(friendlyError({ message: "PAYMENT_NOT_AVAILABLE" }), /doesn't need online payment/i);
  assert.match(friendlyError({ message: "PAYMENT_WINDOW_CLOSED" }), /book again/i);
  assert.match(friendlyError({ message: "PAYMENT_START_FAILED" }), /try again/i);
  assert.equal(friendlyError({ message: "PAYMENT_NOT_FOUND" }), "Booking not found.");
  assert.match(friendlyError({ message: "PAYMENT_ALREADY_STARTED" }), /already in progress/i);
  assert.match(friendlyError({ message: "PAYMENT_PRICE_INVALID" }), /call us/i);
});

test("Error Code Mapper - undoing a no-show whose therapist now has another guest", () => {
  const message = friendlyError({
    message: 'duplicate key value violates unique constraint "bookings_therapist_hour_uniq"',
  });
  assert.match(message, /another guest/);
  assert.match(message, /choose someone else/i);
});

test("Payment labels keep pay-at-spa separate from an online payment that never started", () => {
  assert.equal(paymentLabel("none", false), "Pay at spa");
  assert.equal(paymentLabel("none", true), "Payment not started");
  assert.equal(paymentLabel("paid", true), "Paid");
  assert.equal(paymentLabel("failed", true), "Payment failed");
  assert.notEqual(paymentStyle("none", false), paymentStyle("none", true));
});

test("Status Label and Styles Consistency", () => {
  const statuses = ["confirmed", "arrived", "completed", "cancelled", "no_show"];
  for (const status of statuses) {
    assert.ok(STATUS_LABEL[status], `Missing label for status: ${status}`);
    assert.ok(STATUS_STYLE[status], `Missing style for status: ${status}`);
  }
  assert.strictEqual(STATUS_LABEL.confirmed, "Confirmed");
  assert.strictEqual(STATUS_LABEL.arrived, "Arrived");
  assert.strictEqual(STATUS_LABEL.completed, "Completed");
  assert.strictEqual(STATUS_LABEL.cancelled, "Cancelled");
  assert.strictEqual(STATUS_LABEL.no_show, "No-show");
});
