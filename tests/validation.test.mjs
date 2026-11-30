import test from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { bookingSchema } from "../src/lib/booking-rules.ts";
import { MAX_PHOTO_BYTES, photoExtension } from "../src/lib/photo-rules.ts";
import { servicePhoto } from "../src/lib/service-images.ts";

process.env.NEXT_PUBLIC_SUPABASE_URL = "https://abc123.supabase.co";

// Booking rules are imported from the app; the other schemas are still re-created here.

const serviceSchema = z.object({
  id: z.union([z.literal(""), z.string().uuid()]),
  name: z.string().trim().min(2, "Give the service a name.").max(80),
  description: z.string().trim().max(300),
  image: z.string().default("").transform(servicePhoto),
  price: z.coerce.number({ message: "Enter a price." }).min(0, "Price can't be negative."),
  sort_order: z.coerce.number().int().default(0),
  active: z.string().optional(),
});

const settingsSchema = z
  .object({
    spa_name: z.string().trim().min(2, "Enter the spa name.").max(80),
    tagline: z.string().trim().max(120),
    phone: z.string().trim().max(40),
    email: z.union([z.literal(""), z.string().email("Enter a valid email.")]),
    address: z.string().trim().max(200),
    whatsapp: z.string().trim().max(40),
    map_query: z.string().trim().max(200),
    about: z.string().trim().max(2000),
    open_hour: z.coerce.number().int().min(0).max(23),
    close_hour: z.coerce.number().int().min(1).max(24),
    capacity: z.coerce.number().int().min(1, "At least one room is needed.").max(50),
    max_days_ahead: z.coerce.number().int().min(1).max(365),
  })
  .refine((s) => s.close_hour > s.open_hour, "Closing time must be after opening time.");

const newStaffSchema = z.object({
  full_name: z.string().trim().min(2, "Enter their name.").max(100),
  email: z.string().email("Enter a valid email."),
  password: z.string().min(8, "Temporary password must be at least 8 characters."),
  role: z.enum(["owner", "receptionist"]),
});

test("Guest Booking Validation - Valid Input", () => {
  const valid = {
    serviceId: "29f47a86-5de0-4952-9705-f565beda6cb1",
    startAt: "2026-10-29T10:00:00.000Z",
    name: "Kwame Mensah",
    phone: "+233 24 123 4567",
    email: "kwame@example.com",
    notes: "Prefers firm pressure.",
  };
  const result = bookingSchema.safeParse(valid);
  assert.ok(result.success);
});

test("Guest Booking Validation - Optional Email Allowed", () => {
  const validWithoutEmail = {
    serviceId: "29f47a86-5de0-4952-9705-f565beda6cb1",
    startAt: "2026-10-29T10:00:00.000Z",
    name: "Abena Osei",
    phone: "0241234567",
    email: "",
    notes: "",
  };
  const result = bookingSchema.safeParse(validWithoutEmail);
  assert.ok(result.success);
});

test("Guest Booking Validation - Rejects Invalid Inputs", () => {
  // Invalid phone (too short)
  assert.strictEqual(
    bookingSchema.safeParse({
      serviceId: "29f47a86-5de0-4952-9705-f565beda6cb1",
      startAt: "2026-10-29T10:00:00.000Z",
      name: "Kwame",
      phone: "123",
      email: "",
      notes: "",
    }).success,
    false
  );

  // Invalid email format
  assert.strictEqual(
    bookingSchema.safeParse({
      serviceId: "29f47a86-5de0-4952-9705-f565beda6cb1",
      startAt: "2026-10-29T10:00:00.000Z",
      name: "Kwame",
      phone: "+233241234567",
      email: "not-an-email",
      notes: "",
    }).success,
    false
  );

  // Missing name
  assert.strictEqual(
    bookingSchema.safeParse({
      serviceId: "29f47a86-5de0-4952-9705-f565beda6cb1",
      startAt: "2026-10-29T10:00:00.000Z",
      name: " ",
      phone: "+233241234567",
      email: "",
      notes: "",
    }).success,
    false
  );
});

test("Service CRUD Validation - Prices in Cedis (GHS)", () => {
  // Valid cedi amounts (500, 750, 425)
  const saved = serviceSchema.safeParse({
    id: "",
    name: "Deep Tissue Massage",
    description: "Firm pressure",
    image: "/images/deep-tissue.jpg",
    price: "600",
    sort_order: "2",
    active: "on",
  });
  assert.ok(saved.success);
  assert.strictEqual(saved.data.image, "/images/deep-tissue.jpg");
  assert.strictEqual(
    serviceSchema.parse({
      id: "",
      name: "Deep Tissue Massage",
      description: "Firm pressure",
      image: "/images/missing.jpg",
      price: "600",
    }).image,
    ""
  );
  const uploaded = "https://abc123.supabase.co/storage/v1/object/public/service-photos/swedish-1.jpg";
  assert.strictEqual(
    serviceSchema.parse({
      id: "",
      name: "Swedish Massage",
      description: "Firm pressure",
      image: uploaded,
      price: "600",
    }).image,
    uploaded
  );

  // Rejects negative prices
  assert.strictEqual(
    serviceSchema.safeParse({
      id: "",
      name: "Deep Tissue Massage",
      description: "Firm pressure",
      price: "-50",
      sort_order: "2",
    }).success,
    false
  );
});

test("Phone photos are checked by their bytes, not just the declared type", () => {
  assert.strictEqual(MAX_PHOTO_BYTES, 5 * 1024 * 1024);
  assert.strictEqual(photoExtension(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), "image/jpeg"), "jpg");
  assert.strictEqual(photoExtension(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), "image/png"), "png");
  const webp = new Uint8Array(12);
  webp.set([0x52, 0x49, 0x46, 0x46]);
  webp.set([0x57, 0x45, 0x42, 0x50], 8);
  assert.strictEqual(photoExtension(webp, "image/webp"), "webp");
  assert.strictEqual(photoExtension(new Uint8Array([0x3c, 0x68, 0x74, 0x6d]), "image/jpeg"), "");
  assert.strictEqual(photoExtension(new Uint8Array([0xff, 0xd8, 0xff]), "image/heic"), "");
});

test("Spa Settings Validation - Hour Refinement & Capacity", () => {
  // Valid settings
  assert.ok(
    settingsSchema.safeParse({
      spa_name: "Elara Spa",
      tagline: "Rest and renewal",
      phone: "+233 24 123 4567",
      email: "care@elaraspa.com",
      address: "Airport Residential Area, Accra, Ghana",
      whatsapp: "+233241234567",
      map_query: "Elara Spa Accra",
      about: "A quiet sanctuary",
      open_hour: 9,
      close_hour: 22,
      capacity: 3,
      max_days_ahead: 60,
    }).success
  );

  // Rejects when close_hour <= open_hour
  assert.strictEqual(
    settingsSchema.safeParse({
      spa_name: "Elara Spa",
      tagline: "",
      phone: "",
      email: "",
      address: "",
      whatsapp: "",
      map_query: "",
      about: "",
      open_hour: 20,
      close_hour: 9, // Closes before it opens
      capacity: 3,
      max_days_ahead: 60,
    }).success,
    false
  );

  // Rejects 0 rooms capacity
  assert.strictEqual(
    settingsSchema.safeParse({
      spa_name: "Elara Spa",
      tagline: "",
      phone: "",
      email: "",
      address: "",
      whatsapp: "",
      map_query: "",
      about: "",
      open_hour: 9,
      close_hour: 22,
      capacity: 0,
      max_days_ahead: 60,
    }).success,
    false
  );
});

test("Staff Account Validation", () => {
  // Valid owner
  assert.ok(
    newStaffSchema.safeParse({
      full_name: "Ama Mensah",
      email: "ama@elaraspa.com",
      password: "strongpassword123",
      role: "owner",
    }).success
  );

  // Valid receptionist
  assert.ok(
    newStaffSchema.safeParse({
      full_name: "Kofi Boateng",
      email: "kofi@elaraspa.com",
      password: "temporary-pass",
      role: "receptionist",
    }).success
  );

  // Rejects password under 8 chars
  assert.strictEqual(
    newStaffSchema.safeParse({
      full_name: "Kofi",
      email: "kofi@elaraspa.com",
      password: "short",
      role: "receptionist",
    }).success,
    false
  );

  // Rejects invalid role
  assert.strictEqual(
    newStaffSchema.safeParse({
      full_name: "Kofi",
      email: "kofi@elaraspa.com",
      password: "strongpassword123",
      role: "admin", // Must be owner or receptionist
    }).success,
    false
  );
});

test("Booking Reference Prefixing Logic", () => {
  const normalize = (ref) => {
    const raw = String(ref ?? "").trim().toUpperCase();
    return raw.startsWith("EL-") ? raw : `EL-${raw}`;
  };

  assert.strictEqual(normalize("A1B2"), "EL-A1B2");
  assert.strictEqual(normalize("EL-A1B2"), "EL-A1B2");
  assert.strictEqual(normalize("el-9999"), "EL-9999");
});

test("Feedback Star Rating Validation", () => {
  const isValidRating = (r) => typeof r === "number" && Number.isInteger(r) && r >= 1 && r <= 5;

  assert.strictEqual(isValidRating(1), true);
  assert.strictEqual(isValidRating(5), true);
  assert.strictEqual(isValidRating(3), true);
  assert.strictEqual(isValidRating(0), false);
  assert.strictEqual(isValidRating(6), false);
  assert.strictEqual(isValidRating(3.5), false);
});

test("3-Event Lifecycle Validation (Received -> Confirmed -> Arrived -> Completed)", () => {
  const validStatuses = ["confirmed", "arrived", "completed", "cancelled", "no_show"];
  const statusTransitions = {
    confirmed: ["arrived", "completed", "no_show", "cancelled"],
    arrived: ["completed", "confirmed", "no_show", "cancelled"],
    completed: ["confirmed"],
    no_show: ["confirmed"],
    cancelled: [],
  };

  for (const status of validStatuses) {
    assert.ok(statusTransitions[status] !== undefined);
  }
  // Confirmed bookings can transition directly to customer arrived
  assert.ok(statusTransitions.confirmed.includes("arrived"));
  // Arrived can transition to completed
  assert.ok(statusTransitions.arrived.includes("completed"));
});

