import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { BRAND } from "../src/lib/brand.ts";
import { packageSchema } from "../src/lib/package-rules.ts";
import { PACKAGE_PHOTOS, includesFrom, packagePhoto, reserveMessage } from "../src/lib/packages.ts";

const read = (file) => fs.readFileSync(path.resolve(process.cwd(), file), "utf8");

const FORM = {
  id: "",
  name: "Elara One Day Couple Hideout",
  label: "For couples · 24 hours",
  description: "Made for anniversaries.",
  includes: "The room to yourselves for 24 hours\nMassage\nBreakfast, lunch and supper",
  price: "1200",
  image: "/images/candles-towels.jpg",
  sort_order: "1",
  active: "on",
};

test("Packages - what's included is one item per line, without blanks or bullet marks", () => {
  assert.deepStrictEqual(includesFrom("  - Massage \n\n• Breakfast\r\n* Supper\n   \n"), ["Massage", "Breakfast", "Supper"]);
});

test("Packages - the dashboard form becomes a row the database accepts", () => {
  const result = packageSchema.safeParse(FORM);
  assert.ok(result.success, result.error?.issues[0]?.message);
  assert.deepStrictEqual(result.data, {
    id: "",
    name: "Elara One Day Couple Hideout",
    label: "For couples · 24 hours",
    description: "Made for anniversaries.",
    includes: ["The room to yourselves for 24 hours", "Massage", "Breakfast, lunch and supper"],
    price: 1200,
    image: "/images/candles-towels.jpg",
    sort_order: 1,
    active: true,
  });
});

test("Packages - an unticked box hides the package", () => {
  const unticked = { ...FORM };
  delete unticked.active;
  const result = packageSchema.safeParse(unticked);
  assert.ok(result.success);
  assert.strictEqual(result.data.active, false);
});

test("Packages - a package needs a name and a price that isn't negative", () => {
  const noName = packageSchema.safeParse({ ...FORM, name: " " });
  assert.ok(!noName.success);
  assert.strictEqual(noName.error.issues[0].message, "Give the package a name.");

  const negative = packageSchema.safeParse({ ...FORM, price: "-5" });
  assert.ok(!negative.success);
  assert.strictEqual(negative.error.issues[0].message, "Price can't be negative.");
});

test("Packages - at least one included item is required", () => {
  const result = packageSchema.safeParse({ ...FORM, includes: "\n  \n" });
  assert.ok(!result.success);
  assert.strictEqual(result.error.issues[0].message, "List at least one thing the package includes.");
});

test("Packages - only the site's own photos can be chosen", () => {
  assert.ok(PACKAGE_PHOTOS.length >= 3);
  for (const photo of PACKAGE_PHOTOS) {
    assert.ok(fs.existsSync(path.resolve(process.cwd(), "public", `.${photo.src}`)), `${photo.src} is missing`);
    assert.strictEqual(packagePhoto(photo.src), photo.src);
  }
  assert.strictEqual(packagePhoto("https://example.com/x.jpg"), PACKAGE_PHOTOS[0].src);
  assert.strictEqual(packagePhoto(""), PACKAGE_PHOTOS[0].src);
});

test("Packages - the WhatsApp message names the package", () => {
  assert.strictEqual(
    reserveMessage("Elara Special"),
    "Hello Elara, I'd like to reserve the Elara Special.",
  );
});

test("0009 adds packages, directions and the new address, safely twice", () => {
  const s = read("supabase/migrations/0009_packages_location.sql");
  assert.ok(s.includes("create table if not exists public.packages"));
  assert.ok(s.includes("alter table public.packages enable row level security"));
  assert.ok(s.includes("for select using (active or public.is_staff())"), "Hidden packages must stay private");
  assert.ok(s.includes("for all using (public.is_owner()) with check (public.is_owner())"), "Only the owner edits packages");
  assert.ok(s.includes("Elara One Day Couple Hideout"));
  assert.ok(s.includes("1200"));
  assert.ok(s.includes("where not exists (select 1 from public.packages)"), "Seeding twice must not duplicate");
  assert.ok(s.includes("add column if not exists directions"));
  assert.ok(s.includes("'Mirage, Ho'"));
  assert.ok(s.includes("where address = 'Ho Mirage'"), "Only the old address is replaced");
});

test("Address - reads Mirage, Ho", () => {
  assert.strictEqual(BRAND.address, "Mirage, Ho");
});

test("Contact and Location are separate pages, and Packages is in the menu", () => {
  assert.ok(fs.existsSync(path.resolve(process.cwd(), "src/app/(site)/contact/page.tsx")));
  const location = read("src/app/(site)/location/page.tsx");
  assert.ok(location.includes("mapsEmbedSrc"), "Location keeps the map");
  assert.ok(!location.includes("telHref"), "Phone numbers live on the Contact page");

  const nav = read("src/components/site-nav.tsx");
  for (const href of ['href: "/#packages"', 'href: "/location"', 'href: "/contact"']) {
    assert.ok(nav.includes(href), `Menu is missing ${href}`);
  }
  assert.ok(read("src/app/sitemap.ts").includes('"/contact"'));
  assert.ok(read("src/app/(site)/page.tsx").includes('id="packages"'));
  assert.ok(read("src/app/dashboard/nav.tsx").includes('href: "/dashboard/packages"'));
});
