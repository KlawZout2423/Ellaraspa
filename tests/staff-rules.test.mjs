import test from "node:test";
import assert from "node:assert/strict";
import { roleChangePrompt, staffChangeSchema, switchOffPrompt } from "../src/lib/staff-rules.ts";

test("staff changes - only a role or access can be changed", () => {
  assert.ok(staffChangeSchema.safeParse({ active: false }).success);
  assert.ok(staffChangeSchema.safeParse({ role: "owner" }).success);
  for (const bad of [{ role: "admin" }, { email: "x@y.z" }, { active: "no" }, {}, null]) {
    assert.equal(staffChangeSchema.safeParse(bad).success, false, JSON.stringify(bad));
  }
});

test("role change - making someone an owner says what they'll be able to do", () => {
  const text = roleChangePrompt("Efua", "owner");
  assert.match(text, /Efua/);
  assert.match(text, /owner/);
  assert.match(text, /prices, staff and settings/);
});

test("role change - making an owner a receptionist says what they lose", () => {
  const text = roleChangePrompt("Efua", "receptionist");
  assert.match(text, /receptionist/);
  assert.match(text, /no longer/);
});

test("switch off - says how many upcoming sessions need someone else", () => {
  assert.doesNotMatch(switchOffPrompt("Ama", 0), /upcoming/);
  assert.match(switchOffPrompt("Ama", 1), /1 upcoming session /);
  assert.match(switchOffPrompt("Ama", 3), /3 upcoming sessions /);
  assert.match(switchOffPrompt("Ama", 3), /Ama/);
});

test("therapist label - marks someone switched off", async () => {
  const { therapistLabel } = await import("../src/lib/format.ts");
  assert.equal(therapistLabel({ full_name: "Ama K", active: true }), "Ama K");
  assert.equal(therapistLabel({ full_name: "Ama K", active: false }), "Ama K (switched off)");
});
