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
import { SERVICE_PHOTOS, isUploadedPhoto, serviceImage, servicePhoto } from "../src/lib/service-images.ts";

process.env.NEXT_PUBLIC_SUPABASE_URL = "https://abc123.supabase.co";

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

test("Services - every treatment the owner switches on is shown, whatever its name", () => {
  const rows = [
    { id: "a", name: "Hot Stone Therapy", description: "", price: "480.00", active: true, sort_order: 1 },
    { id: "b", name: "Massage Therapy", description: "Release Tension", price: "0", active: true, sort_order: 2 },
  ];
  assert.deepStrictEqual(
    customerServices(rows).map((s) => [s.name, s.price]),
    [["Hot Stone Therapy", 480], ["Massage Therapy", 0]],
  );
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
  assert.strictEqual(serviceImage("Nail Care"), "/images/manicure.jpg");
  assert.strictEqual(serviceImage("Wellness & Relaxation"), "/images/candles-towels.jpg");
});

test("Service images - Deep Tissue gets its own photo, other massages keep theirs", () => {
  assert.strictEqual(serviceImage("Deep Tissue Massage"), "/images/deep-tissue.jpg");
  assert.strictEqual(serviceImage("deep tissue"), "/images/deep-tissue.jpg");
  assert.strictEqual(serviceImage("Indian Head massage"), "/images/back-massage.jpg");
});

test("Service images - the owner's treatments each get the photo chosen for them", () => {
  assert.strictEqual(serviceImage("Swedish Massage"), "/images/swedish-massage.jpg");
  assert.strictEqual(serviceImage("Swedish Massage + sauna Bath"), "/images/sauna.jpg");
  assert.strictEqual(serviceImage("Sauna Bath"), "/images/sauna-relax.jpg");
  assert.strictEqual(serviceImage("Nail Care"), "/images/manicure.jpg");
  assert.strictEqual(serviceImage("Chair Massage"), "/images/chair-massage.jpg");
  assert.strictEqual(serviceImage("Aromatherapy Massage"), "/images/aromatherapy.jpg");
  assert.strictEqual(serviceImage("Hot Stone Therapy"), "/images/salt-stones.jpg");
});

test("Service images - a chosen photo wins, blank keeps the suggestion", () => {
  assert.strictEqual(
    serviceImage("Swedish Massage", "/images/nail-care.jpg"),
    "/images/nail-care.jpg",
  );
  assert.strictEqual(serviceImage("Swedish Massage", ""), "/images/swedish-massage.jpg");
  assert.strictEqual(serviceImage("Swedish Massage", null), "/images/swedish-massage.jpg");
  assert.strictEqual(servicePhoto("/images/not-a-photo.jpg"), "");
  const uploaded = "https://abc123.supabase.co/storage/v1/object/public/service-photos/service-1-abc.jpg";
  assert.strictEqual(isUploadedPhoto(uploaded), true);
  assert.strictEqual(servicePhoto(uploaded), uploaded);
  const otherProject = uploaded.replace("abc123", "other999");
  assert.strictEqual(isUploadedPhoto(otherProject), false);
  assert.strictEqual(servicePhoto(otherProject), "");
  assert.strictEqual(isUploadedPhoto("https://example.com/photo.jpg"), false);
  assert.strictEqual(servicePhoto("https://example.com/photo.jpg"), "");
});

test("Service photo list - every photo the owner can pick exists on disk", () => {
  assert.ok(SERVICE_PHOTOS.length > 0);
  for (const photo of SERVICE_PHOTOS) {
    assert.ok(
      fs.existsSync(path.resolve(process.cwd(), "public", `.${photo.src}`)),
      `Missing ${photo.src}`,
    );
    assert.strictEqual(servicePhoto(photo.src), photo.src);
  }
});

test("Package photos - both package photos are on the owner's pick list", async () => {
  const { PACKAGE_PHOTOS, packagePhoto } = await import("../src/lib/packages.ts");
  assert.ok(PACKAGE_PHOTOS.some((photo) => photo.src === "/images/couple-breakfast.jpg"));
  assert.ok(PACKAGE_PHOTOS.some((photo) => photo.src === "/images/breakfast-in-bed.jpg"));
  assert.strictEqual(packagePhoto("/images/couple-breakfast.jpg"), "/images/couple-breakfast.jpg");
  for (const photo of PACKAGE_PHOTOS) {
    assert.ok(fs.existsSync(path.resolve(process.cwd(), "public", `.${photo.src}`)), `Missing ${photo.src}`);
  }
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
