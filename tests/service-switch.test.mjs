import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { servicesSwitchState } from "../src/lib/service-switch.ts";

const read = (file) => fs.readFileSync(path.resolve(process.cwd(), file), "utf8");

test("all treatments on: one click offers to switch everything off", () => {
  const state = servicesSwitchState([{ active: true }, { active: true }]);
  assert.equal(state.anyActive, true);
  assert.equal(state.label, "Switch all off");
  assert.match(state.status, /All 2 treatments are bookable/);
});

test("some on, some off: the switch still offers to close everything", () => {
  const state = servicesSwitchState([{ active: true }, { active: false }]);
  assert.equal(state.anyActive, true);
  assert.equal(state.label, "Switch all off");
  assert.match(state.status, /1 of 2 treatments are bookable/);
});

test("everything off: one click brings all treatments back", () => {
  const state = servicesSwitchState([{ active: false }, { active: false }]);
  assert.equal(state.anyActive, false);
  assert.equal(state.label, "Switch all on");
  assert.match(state.status, /cannot book online/);
});

test("no treatments: nothing to switch", () => {
  const state = servicesSwitchState([]);
  assert.equal(state.anyActive, false);
  assert.equal(state.label, "Switch all on");
  assert.equal(state.status, "No treatments yet.");
});

test("the master switch reuses the existing active flag and clears the site cache", () => {
  const actions = read("src/app/dashboard/actions.ts");
  const block = actions.slice(actions.indexOf("export async function setAllServicesActive"));
  assert.ok(block.includes('.from("services")'));
  assert.ok(block.includes(".update({ active })"));
  assert.ok(block.includes("updateTag(SITE_TAGS.services)"));
  assert.ok(block.includes("staffOrError(true)"), "only the owner may switch every treatment");
});

test("Services & prices shows the master switch above the list", () => {
  const page = read("src/app/dashboard/services/page.tsx");
  assert.ok(page.includes("<AllServicesSwitch services={services} />"));
  const component = read("src/app/dashboard/services/all-services-switch.tsx");
  assert.ok(component.includes("setAllServicesActive(!anyActive)"));
});
