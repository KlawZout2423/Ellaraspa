import test from "node:test";
import assert from "node:assert/strict";
import { formatPrice } from "../src/lib/format.ts";
import { menuItems } from "../src/lib/menu.ts";

const service = (overrides = {}) => ({
  id: "s1",
  name: "Massage Therapy",
  description: "Release Tension | Restore Balance",
  expect: ["Warm towels"],
  price: 150,
  active: true,
  sort_order: 1,
  ...overrides,
});
const pkg = (overrides = {}) => ({
  id: "p1",
  name: "Couple Hideout",
  label: "For couples · 24 hours",
  description: "Made for anniversaries.",
  includes: ["Massage"],
  price: 1200,
  image: "/images/candles-towels.jpg",
  active: true,
  sort_order: 0,
  ...overrides,
});

test("treatments come first, then packages", () => {
  const items = menuItems([service(), service({ id: "s2", name: "Nail Care" })], [pkg()], "GHS");
  assert.deepEqual(
    items.map((i) => [i.kind, i.id]),
    [
      ["treatment", "s1"],
      ["treatment", "s2"],
      ["package", "p1"],
    ],
  );
});

test("a treatment without expect gets an empty list", () => {
  const row = service();
  delete row.expect; // a row from before migration 0011
  const [item] = menuItems([row], [], "GHS");
  assert.deepEqual(item.expect, []);
});

test("no packages means just the treatments", () => {
  assert.deepEqual(
    menuItems([service()], [], "GHS").map((i) => i.kind),
    ["treatment"],
  );
});

test("placeholder services are flagged", () => {
  const [real, placeholder] = menuItems([service(), service({ id: "owner-massage" })], [], "GHS");
  assert.equal(real.placeholder, false);
  assert.equal(placeholder.placeholder, true);
});

test("prices use the spa's price format", () => {
  const [free, paid] = menuItems([service({ price: 0 })], [pkg()], "GHS");
  assert.equal(free.price, formatPrice(0, "GHS"));
  assert.equal(paid.price, formatPrice(1200, "GHS"));
});

test("treatments use their photo by name, packages their chosen photo", () => {
  const [t, p] = menuItems([service({ name: "Nail Care" })], [pkg()], "GHS");
  assert.equal(t.image, "/images/nail-care.jpg");
  assert.equal(p.image, "/images/candles-towels.jpg");
});
