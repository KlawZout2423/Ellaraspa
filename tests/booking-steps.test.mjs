import test from "node:test";
import assert from "node:assert/strict";
import { canConfirm, confirmHint, startingStep } from "../src/lib/booking-steps.ts";

const services = [{ id: "a1" }, { id: "owner-massage" }];

test("starts on screen 2 only for a real, bookable treatment", () => {
  assert.equal(startingStep("a1", services), 2);
  assert.equal(startingStep("zzz", services), 1);
  assert.equal(startingStep("owner-massage", services), 1);
  assert.equal(startingStep("", services), 1);
});

test("confirm needs name, phone and the tick", () => {
  const ok = { name: "Ama", phone: "024 850 2367", agreed: true };
  assert.equal(canConfirm(ok), true);
  assert.equal(canConfirm({ ...ok, agreed: false }), false);
  assert.equal(canConfirm({ ...ok, name: "A" }), false);
  assert.equal(canConfirm({ ...ok, phone: "123" }), false);
});

test("the hint names what is missing, in order", () => {
  assert.equal(confirmHint({ name: "", phone: "", agreed: false }), "Add your name");
  assert.equal(confirmHint({ name: "Ama", phone: "", agreed: false }), "Add your phone number");
  assert.equal(confirmHint({ name: "Ama", phone: "0248502367", agreed: false }), "Tick the box to continue");
  assert.equal(confirmHint({ name: "Ama", phone: "0248502367", agreed: true }), "");
});

test("usableStep never shows a screen whose data has gone", async () => {
  const { usableStep } = await import("../src/lib/booking-steps.ts");
  assert.equal(usableStep(3, { serviceId: "a1", startAt: "" }), 2);
  assert.equal(usableStep(3, { serviceId: "", startAt: "" }), 1);
  assert.equal(usableStep(2, { serviceId: "", startAt: "" }), 1);
  assert.equal(usableStep(3, { serviceId: "a1", startAt: "2026-11-02T10:00:00.000Z" }), 3);
  assert.equal(usableStep(1, { serviceId: "", startAt: "" }), 1);
});
