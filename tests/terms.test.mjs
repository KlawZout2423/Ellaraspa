import test from "node:test";
import assert from "node:assert/strict";
import { HOUSE_RULES, TERMS_SECTIONS, TERMS_VERSION } from "../src/lib/terms.ts";

test("terms version is a date string", () => assert.match(TERMS_VERSION, /^\d{4}-\d{2}-\d{2}$/));

test("three house rules, conduct first", () => {
  assert.equal(HOUSE_RULES.length, 3);
  assert.equal(
    HOUSE_RULES[0],
    "Elara offers professional, therapeutic treatments only. Inappropriate behaviour towards our therapists ends the session at once.",
  );
  assert.equal(
    HOUSE_RULES[1],
    "The full price is paid when you book online, securely through Hubtel. Booked sessions are not refundable, but can be rebooked.",
  );
});

test("ten full sections carry the owner's two rules", () => {
  assert.equal(TERMS_SECTIONS.length, 10);
  assert.match(TERMS_SECTIONS[0].body, /sexual services/);
  assert.match(TERMS_SECTIONS[1].body, /not refundable/);
  assert.ok(TERMS_SECTIONS.every((s) => s.title.trim() && s.body.trim()));
});
