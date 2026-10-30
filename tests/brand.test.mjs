import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  OWNER_SERVICES,
  customerServices,
  dropPlaceholders,
  isPlaceholderService,
  needsOf,
} from "../src/lib/brand.ts";
import { whatsappHref } from "../src/lib/contact.ts";
import { formatPrice } from "../src/lib/format.ts";
import { serviceImage } from "../src/lib/service-images.ts";

test("Owner services - each offers words for the picker and asks for a price", () => {
  assert.strictEqual(OWNER_SERVICES.length, 5);
  for (const s of OWNER_SERVICES) {
    assert.ok(needsOf(s.description).length >= 2, `${s.name} has no words to pick`);
    assert.strictEqual(formatPrice(s.price, "GHS"), "Ask for price", `${s.name} has an invented price`);
  }
});

test("Settings - seeded placeholder values never reach a customer", () => {
  const cleaned = dropPlaceholders({
    spa_name: "Elara Spa",
    tagline: "A sanctuary for rest and renewal",
    phone: "+233 24 123 4567",
    whatsapp: "+233241234567",
    email: "care@elaraspa.com",
    address: "Airport Residential Area, Accra, Ghana",
    map_query: "Airport Residential Area, Accra, Ghana",
    open_hour: 9,
  });
  assert.deepStrictEqual(cleaned, { open_hour: 9 });
});

test("Settings - the older Nigerian placeholders are dropped too", () => {
  const cleaned = dropPlaceholders({
    phone: "+234 800 000 0000",
    whatsapp: "+234 800 000 0000",
    email: "hello@elaraspa.example",
    address: "12 Admiralty Way, Lekki Phase 1, Lagos",
    map_query: "Admiralty Way, Lekki Phase 1, Lagos",
  });
  assert.deepStrictEqual(cleaned, {});
});

test("Settings - the town-only address from the setup script gives way to the real one", () => {
  const cleaned = dropPlaceholders({
    address: "Ho, Volta Region, Ghana",
    map_query: "Ho, Volta Region, Ghana",
  });
  assert.deepStrictEqual(cleaned, {});
});

test("Settings - anything the owner typed is kept", () => {
  const owner = { phone: "0551234567", address: "Bankoe Road, Ho", email: "", about: "Our story." };
  assert.deepStrictEqual(dropPlaceholders(owner), owner);
});

test("Services - sample treatments are replaced by the owner's five", () => {
  const samples = ["Swedish Massage", "Deep Tissue Massage", "Hot Stone Therapy"].map((name, i) => ({
    id: `id-${i}`,
    name,
    description: "",
    price: 350,
    active: true,
    sort_order: i,
  }));
  assert.deepStrictEqual(customerServices(samples), OWNER_SERVICES);
});

test("Services - the owner's own treatments win over the samples", () => {
  const rows = [
    { id: "a", name: "Swedish Massage", description: "", price: 350, active: true, sort_order: 1 },
    { id: "b", name: "Massage Therapy", description: "Release Tension", price: 300, active: true, sort_order: 2 },
  ];
  assert.deepStrictEqual(customerServices(rows), [rows[1]]);
});

test("Services - an empty menu stays empty", () => {
  assert.deepStrictEqual(customerServices([]), []);
});

test("Services - placeholder ids are told apart from real database ids", () => {
  assert.strictEqual(isPlaceholderService(OWNER_SERVICES[0].id), true);
  assert.strictEqual(isPlaceholderService("3f2b8c1e-7a4d-4e21-9c55-0d6f1a2b3c4d"), false);
});

test("Needs - the owner's flyer lines split into words people can pick", () => {
  assert.deepStrictEqual(needsOf("Release Tension | Restore Balance"), ["Release Tension", "Restore Balance"]);
  assert.deepStrictEqual(needsOf("Healthy Nails / Lasting Confidence"), ["Healthy Nails", "Lasting Confidence"]);
  assert.deepStrictEqual(needsOf("Mind | Body | Spirit"), ["Mind", "Body", "Spirit"]);
});

test("Needs - an ordinary sentence is not chopped into pieces", () => {
  assert.deepStrictEqual(needsOf("Long, flowing strokes that ease tension."), []);
  assert.deepStrictEqual(needsOf(""), []);
});

test("Service images - each flyer service gets a matching photo", () => {
  assert.strictEqual(serviceImage("Massage Therapy"), "/images/back-massage.jpg");
  assert.strictEqual(serviceImage("Facial Treatments"), "/images/facial-glow.jpg");
  assert.strictEqual(serviceImage("Body Treatments"), "/images/salt-stones.jpg");
  assert.strictEqual(serviceImage("Nail Care"), "/images/nail-care.jpg");
  assert.strictEqual(serviceImage("Wellness & Relaxation"), "/images/candles-towels.jpg");
});

test("WhatsApp links - a local Ghana number gets its country code", () => {
  assert.strictEqual(whatsappHref("0248502367"), "https://wa.me/233248502367");
});

test("WhatsApp links - a number already in international form is left alone", () => {
  assert.strictEqual(whatsappHref("+233 24 850 2367"), "https://wa.me/233248502367");
});

test("Service images - every photo the site can pick exists on disk", () => {
  for (const name of [...OWNER_SERVICES.map((s) => s.name), "Something new"]) {
    const file = path.resolve(process.cwd(), "public", `.${serviceImage(name)}`);
    assert.ok(fs.existsSync(file), `Missing photo for ${name}: ${file}`);
  }
});
