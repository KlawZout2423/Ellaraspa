"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { getStaff, type Staff } from "@/lib/auth";
import { getSettings, SITE_TAGS } from "@/lib/data";
import { sendRefundNotice } from "@/lib/email";
import { friendlyError, STAFF_KEY_ERROR, staffAccountError } from "@/lib/format";
import { expectField, packageSchema } from "@/lib/package-rules";
import { corporateOfferSchema } from "@/lib/corporate-rules";
import { requestHubtelRefund } from "@/lib/payment-gateway";
import { isChosenPhotoFile, MAX_PHOTO_BYTES, photoExtension } from "@/lib/photo-rules";
import { GHANA_PHONE_ERROR, normalizeGhanaPhone } from "@/lib/phone";
import { servicePhoto, isUploadedPhoto } from "@/lib/service-images";
import { staffChangeSchema, type StaffChange } from "@/lib/staff-rules";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import type { ActionResult, BookingStatus } from "@/lib/types";

async function staffOrError(ownerOnly = false): Promise<{ staff: Staff } | { error: string }> {
  const staff = await getStaff();
  if (!staff) return { error: "Please sign in again." };
  if (ownerOnly && staff.role !== "owner") return { error: "Only the owner can do that." };
  return { staff };
}

function refresh() {
  revalidatePath("/dashboard", "layout");
}

type PhotoUpload = { ok: true; url: string } | { ok: false; error: string };

async function uploadSpaPhotoFile(
  file: File,
  id: string,
  kind: "service" | "package" = "service",
): Promise<PhotoUpload> {
  if (file.size === 0) return { ok: false, error: "That photo is empty. Please choose another." };
  if (file.size > MAX_PHOTO_BYTES) return { ok: false, error: "Please choose a photo under 5 MB." };

  const bytes = new Uint8Array(await file.arrayBuffer());
  const extension = photoExtension(bytes, file.type);
  if (!extension) return { ok: false, error: "Use a real JPG, PNG or WebP photo from your phone." };

  const supabase = createAdminClient();
  const cleanId = id.replace(/[^a-zA-Z0-9-]/g, "") || "new";
  const objectPath = `${kind}-${cleanId}-${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage
    .from("service-photos")
    .upload(objectPath, bytes, { contentType: file.type, upsert: false });
  if (error) return { ok: false, error: "Couldn't upload that photo. Please try again." };

  const url = supabase.storage.from("service-photos").getPublicUrl(objectPath).data.publicUrl;
  if (!isUploadedPhoto(url)) {
    await supabase.storage.from("service-photos").remove([objectPath]);
    return { ok: false, error: "Couldn't upload that photo. Please try again." };
  }
  return { ok: true, url };
}

async function removeSpaPhoto(url: string): Promise<void> {
  if (!isUploadedPhoto(url)) return;
  const objectPath = new URL(url).pathname.split("/").pop() ?? "";
  if (!/^[A-Za-z0-9._-]+$/.test(objectPath)) return;
  const supabase = createAdminClient();
  await supabase.storage.from("service-photos").remove([objectPath]);
}

// ---------------------------------------------------------------------------
// Bookings
// ---------------------------------------------------------------------------

// Checking in goes through checkInBooking, which also records the therapist.
const STATUSES: BookingStatus[] = ["confirmed", "completed", "cancelled", "no_show"];

export async function setBookingStatus(id: string, status: BookingStatus): Promise<ActionResult> {
  const auth = await staffOrError();
  if ("error" in auth) return { ok: false, error: auth.error };
  if (!STATUSES.includes(status)) return { ok: false, error: "Unknown status." };

  const supabase = await createClient();
  const { error } = await supabase.from("bookings").update({ status }).eq("id", id);
  if (error) return { ok: false, error: friendlyError(error) };
  refresh();
  return { ok: true };
}

export async function rescheduleBooking(id: string, startAt: string): Promise<ActionResult> {
  const auth = await staffOrError();
  if ("error" in auth) return { ok: false, error: auth.error };
  if (!z.iso.datetime().safeParse(startAt).success) return { ok: false, error: "Choose a new time." };

  const supabase = await createClient();
  const { data: therapistCleared, error } = await supabase.rpc("reschedule_booking", {
    p_booking_id: id,
    p_start_at: startAt,
  });
  if (error) return { ok: false, error: friendlyError(error) };
  refresh();
  return {
    ok: true,
    message: therapistCleared
      ? "Booking moved. The therapist is busy at the new time, so choose another."
      : "Booking moved.",
  };
}

type RefundRow = {
  reference: string;
  service_name: string;
  price: number | string;
  customer_name: string;
  customer_email: string | null;
  start_at: string;
  status: BookingStatus;
  payment_required: boolean;
  payment_status: string;
  payment_amount: number | string | null;
  payment_transaction_id: string | null;
  payment_order_id: string | null;
};

/** Owner-only: Hubtel must accept the refund before the booking is changed. */
export async function refundAndCancelBooking(id: string): Promise<ActionResult> {
  const auth = await staffOrError(true);
  if ("error" in auth) return { ok: false, error: auth.error };

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("bookings")
    .select(
      "reference, service_name, price, customer_name, customer_email, start_at, status, payment_required, payment_status, payment_amount, payment_transaction_id, payment_order_id",
    )
    .eq("id", id)
    .maybeSingle();
  if (error || !data) return { ok: false, error: "Booking not found." };
  const booking = data as RefundRow;
  if (!booking.payment_required || !["paid", "anomaly"].includes(booking.payment_status)) {
    return { ok: false, error: "This booking has no payment to refund." };
  }
  if (booking.status === "cancelled" || booking.payment_status === "refunded") {
    return { ok: false, error: "This booking has already been refunded or cancelled." };
  }

  const refundId = booking.payment_order_id || booking.payment_transaction_id;
  if (!refundId) {
    return { ok: false, error: "Hubtel did not leave a refund reference. Please contact Hubtel support." };
  }

  try {
    await requestHubtelRefund(refundId, Number(booking.payment_amount ?? booking.price));
  } catch (err) {
    return { ok: false, error: friendlyError({ message: err instanceof Error ? err.message : "" }) };
  }

  const { error: updateError } = await admin
    .from("bookings")
    .update({ status: "cancelled", payment_status: "refunded" })
    .eq("id", id);
  if (updateError) return { ok: false, error: friendlyError(updateError) };

  if (booking.customer_email) {
    try {
      const settings = await getSettings();
      await sendRefundNotice(
        {
          to: booking.customer_email,
          customerName: booking.customer_name,
          reference: booking.reference,
          serviceName: booking.service_name,
          price: Number(booking.payment_amount ?? booking.price),
          startAt: booking.start_at,
        },
        settings,
      );
    } catch (err) {
      console.warn("Refund notice skipped:", err instanceof Error ? err.message : "unknown");
    }
  }

  refresh();
  revalidatePath(`/book/${booking.reference}`);
  return { ok: true, message: "Payment refunded and booking cancelled. The guest has been notified." };
}

// ---------------------------------------------------------------------------
// Therapists. Reception adds and assigns them; only the owner renames or switches them off.
// ---------------------------------------------------------------------------

const therapistName = z
  .string()
  .trim()
  .min(2, "Enter the therapist's name (2 to 100 characters).")
  .max(100, "Enter the therapist's name (2 to 100 characters).");

async function addTherapistRow(name: string): Promise<{ id: string; created: boolean } | { error: string }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("add_therapist", { p_full_name: name });
  if (error) return { error: friendlyError(error) };
  return data as { id: string; created: boolean };
}

export async function addTherapist(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const auth = await staffOrError();
  if ("error" in auth) return { ok: false, error: auth.error };

  const parsed = therapistName.safeParse(formData.get("full_name") ?? "");
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const result = await addTherapistRow(parsed.data);
  if ("error" in result) return { ok: false, error: result.error };
  refresh();
  return {
    ok: true,
    message: result.created ? `${parsed.data} added.` : `${parsed.data} is already on the list.`,
  };
}

/** Adds a therapist who isn't on the list yet and puts them on this booking. */
export async function addTherapistToBooking(bookingId: string, name: string): Promise<ActionResult> {
  const auth = await staffOrError();
  if ("error" in auth) return { ok: false, error: auth.error };
  if (!z.uuid().safeParse(bookingId).success) return { ok: false, error: "Booking not found." };

  const parsed = therapistName.safeParse(name);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const result = await addTherapistRow(parsed.data);
  if ("error" in result) return { ok: false, error: result.error };

  const supabase = await createClient();
  const { error } = await supabase.rpc("assign_therapist", {
    p_booking_id: bookingId,
    p_therapist_id: result.id,
  });
  refresh();
  if (error) return { ok: false, error: friendlyError(error) };
  return { ok: true, message: "Therapist saved." };
}

export async function assignTherapist(bookingId: string, therapistId: string | null): Promise<ActionResult> {
  const auth = await staffOrError();
  if ("error" in auth) return { ok: false, error: auth.error };
  if (!z.uuid().safeParse(bookingId).success) return { ok: false, error: "Booking not found." };
  if (therapistId !== null && !z.uuid().safeParse(therapistId).success) {
    return { ok: false, error: "Choose the therapist first." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("assign_therapist", {
    p_booking_id: bookingId,
    p_therapist_id: therapistId,
  });
  if (error) return { ok: false, error: friendlyError(error) };
  refresh();
  return { ok: true, message: "Therapist saved." };
}

export async function checkInBooking(bookingId: string, therapistId: string): Promise<ActionResult> {
  const auth = await staffOrError();
  if ("error" in auth) return { ok: false, error: auth.error };
  if (!z.uuid().safeParse(bookingId).success) return { ok: false, error: "Booking not found." };
  if (!z.uuid().safeParse(therapistId).success) return { ok: false, error: "Choose the therapist first." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("check_in_booking", {
    p_booking_id: bookingId,
    p_therapist_id: therapistId,
  });
  if (error) return { ok: false, error: friendlyError(error) };
  refresh();
  return { ok: true };
}

export async function updateTherapist(
  id: string,
  changes: { full_name?: string; active?: boolean; sort_order?: number },
): Promise<ActionResult> {
  const auth = await staffOrError(true);
  if ("error" in auth) return { ok: false, error: auth.error };
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Therapist not found." };

  const parsed = z
    .object({
      full_name: therapistName.optional(),
      active: z.boolean().optional(),
      sort_order: z.number().int().min(-1000).max(1000).optional(),
    })
    .safeParse(changes);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.from("therapists").update(parsed.data).eq("id", id);
  if (error) return { ok: false, error: friendlyError(error) };
  refresh();
  return { ok: true, message: parsed.data.full_name ? "Name saved." : undefined };
}

const optionalTarget = (max: number, message: string) =>
  z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? null : v),
    z.coerce.number({ message }).int(message).min(1, message).max(max, message).nullable(),
  );

const targetsSchema = z.object({
  sessions_per_month: optionalTarget(999, "Sessions a month must be a whole number from 1 to 999, or left blank."),
  days_per_month: optionalTarget(31, "Days a month must be a whole number from 1 to 31, or left blank."),
});

export async function saveBonusTargets(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const auth = await staffOrError(true);
  if ("error" in auth) return { ok: false, error: auth.error };

  const parsed = targetsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase
    .from("bonus_targets")
    .update({ ...parsed.data, updated_at: new Date().toISOString() })
    .eq("id", 1);
  if (error) return { ok: false, error: friendlyError(error) };
  refresh();
  return { ok: true, message: "Targets saved." };
}

/** Records that staff have seen a new booking, or reached out to its guest. */
export async function markBooking(id: string, field: "acknowledged_at" | "reminded_at"): Promise<ActionResult> {
  const auth = await staffOrError();
  if ("error" in auth) return { ok: false, error: auth.error };
  if (field !== "acknowledged_at" && field !== "reminded_at") return { ok: false, error: "Unknown action." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("bookings")
    .update({ [field]: new Date().toISOString() })
    .eq("id", id);
  if (error) return { ok: false, error: friendlyError(error) };
  refresh();
  return { ok: true };
}

/** Closes a guest's request. Cancelling or moving the booking closes it automatically. */
export async function resolveRequest(id: string, status: "done" | "declined"): Promise<ActionResult> {
  const auth = await staffOrError();
  if ("error" in auth) return { ok: false, error: auth.error };
  if (status !== "done" && status !== "declined") return { ok: false, error: "Unknown action." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("booking_requests")
    .update({ status, handled_by: auth.staff.id, handled_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return { ok: false, error: friendlyError(error) };
  refresh();
  return { ok: true };
}

const detailsSchema = z.object({
  id: z.uuid(),
  customer_name: z.string().trim().min(2, "Enter the customer's name.").max(100),
  customer_phone: z
    .string()
    .trim()
    .transform((val, ctx) => {
      const normalized = normalizeGhanaPhone(val);
      if (!normalized) {
        ctx.addIssue({ code: "custom", message: GHANA_PHONE_ERROR });
        return z.NEVER;
      }
      return normalized;
    }),
  customer_email: z.union([z.literal(""), z.email("Enter a valid email.")]),
  notes: z.string().trim().max(500),
});

export async function updateBookingDetails(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const auth = await staffOrError();
  if ("error" in auth) return { ok: false, error: auth.error };

  const parsed = detailsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { id, ...v } = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase
    .from("bookings")
    .update({ ...v, customer_email: v.customer_email || null, notes: v.notes || null })
    .eq("id", id);
  if (error) return { ok: false, error: friendlyError(error) };
  refresh();
  return { ok: true, message: "Details saved." };
}

// ---------------------------------------------------------------------------
// Services (owner)
// ---------------------------------------------------------------------------

const serviceSchema = z.object({
  id: z.union([z.literal(""), z.uuid()]),
  name: z.string().trim().min(2, "Give the service a name.").max(80),
  description: z.string().trim().max(300),
  expect: expectField,
  image: z.string().default("").transform(servicePhoto),
  price: z.coerce.number({ message: "Enter a price." }).min(0, "Price can't be negative."),
  sort_order: z.coerce.number().int().default(0),
  active: z.string().optional(),
});

export async function saveService(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const auth = await staffOrError(true);
  if ("error" in auth) return { ok: false, error: auth.error };

  // The file input arrives as a File; validation only needs the text fields.
  const fields = [...formData.entries()].filter(
    (entry): entry is [string, string] => typeof entry[1] === "string",
  );
  const parsed = serviceSchema.safeParse(Object.fromEntries(fields));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { id, active, ...v } = parsed.data;
  const row = { ...v, active: active === "on" };

  const supabase = await createClient();
  let previousImage = "";
  if (id) {
    const { data: existing } = await supabase
      .from("services")
      .select("image")
      .eq("id", id)
      .maybeSingle();
    previousImage = existing?.image ?? "";
  }

  // Upload only when the form is saved, so abandoned forms leave no public photos behind.
  const file = formData.get("photo");
  let uploadedUrl = "";
  if (isChosenPhotoFile(file)) {
    const uploaded = await uploadSpaPhotoFile(file, id);
    if (!uploaded.ok) return { ok: false, error: uploaded.error };
    uploadedUrl = uploaded.url;
    row.image = uploadedUrl;
  }

  const { error } = id
    ? await supabase.from("services").update(row).eq("id", id)
    : await supabase.from("services").insert(row);
  if (error) {
    if (uploadedUrl) await removeSpaPhoto(uploadedUrl);
    return { ok: false, error: friendlyError(error) };
  }

  if (id && previousImage && previousImage !== row.image) {
    await removeSpaPhoto(previousImage);
  }

  updateTag(SITE_TAGS.services);
  refresh();
  revalidatePath("/", "layout");
  return { ok: true, message: id ? "Service updated." : "Service added." };
}

/**
 * One click for a day off: hide every treatment from the website, or bring them all back.
 * Only controls what guests can book next; existing appointments are left untouched.
 */
export async function setAllServicesActive(active: boolean): Promise<ActionResult> {
  const auth = await staffOrError(true);
  if ("error" in auth) return { ok: false, error: auth.error };

  const supabase = await createClient();
  const { error } = await supabase
    .from("services")
    .update({ active })
    .not("id", "is", null);
  if (error) return { ok: false, error: friendlyError(error) };

  updateTag(SITE_TAGS.services);
  refresh();
  revalidatePath("/", "layout");
  return {
    ok: true,
    message: active
      ? "All treatments are switched on. Guests can book online again."
      : "All treatments are switched off. Guests cannot book online until you switch them back on.",
  };
}

// ---------------------------------------------------------------------------
// Packages (owner)
// ---------------------------------------------------------------------------

export async function savePackage(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const auth = await staffOrError(true);
  if ("error" in auth) return { ok: false, error: auth.error };

  // The file input arrives as a File; validation only needs the text fields.
  const fields = [...formData.entries()].filter(
    (entry): entry is [string, string] => typeof entry[1] === "string",
  );
  const parsed = packageSchema.safeParse(Object.fromEntries(fields));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { id, ...row } = parsed.data;

  const supabase = await createClient();
  let previousImage = "";
  if (id) {
    const { data: existing } = await supabase
      .from("packages")
      .select("image")
      .eq("id", id)
      .maybeSingle();
    previousImage = existing?.image ?? "";
  }

  // Upload only when the form is saved, so abandoned forms leave no public photos behind.
  const file = formData.get("photo");
  let uploadedUrl = "";
  if (isChosenPhotoFile(file)) {
    const uploaded = await uploadSpaPhotoFile(file, id, "package");
    if (!uploaded.ok) return { ok: false, error: uploaded.error };
    uploadedUrl = uploaded.url;
    row.image = uploadedUrl;
  }

  const { error } = id
    ? await supabase.from("packages").update(row).eq("id", id)
    : await supabase.from("packages").insert(row);
  if (error) {
    if (uploadedUrl) await removeSpaPhoto(uploadedUrl);
    return { ok: false, error: friendlyError(error) };
  }

  if (id && previousImage && previousImage !== row.image) {
    await removeSpaPhoto(previousImage);
  }

  updateTag(SITE_TAGS.packages);
  refresh();
  revalidatePath("/", "layout");
  return { ok: true, message: id ? "Package updated." : "Package added." };
}

// ---------------------------------------------------------------------------
// Settings (owner)
// ---------------------------------------------------------------------------

const socialLink = z.union([
  z.literal(""),
  z.url({ protocol: /^https?$/, message: "Social links must be full web addresses, starting with https://" }),
]);

const settingsSchema = z
  .object({
    spa_name: z.string().trim().min(2, "Enter the spa name.").max(80),
    tagline: z.string().trim().max(120),
    phone: z.string().trim().max(40),
    phone_alt: z.string().trim().max(40),
    email: z.union([z.literal(""), z.email("Enter a valid email.")]),
    address: z.string().trim().max(200),
    whatsapp: z.string().trim().max(40),
    map_query: z.string().trim().max(200),
    directions: z.string().trim().max(300),
    instagram: socialLink,
    tiktok: socialLink,
    about: z.string().trim().max(2000),
    open_hour: z.coerce.number().int().min(0).max(23),
    close_hour: z.coerce.number().int().min(1).max(24),
    capacity: z.coerce.number().int().min(1, "At least one bed is needed.").max(50),
    max_days_ahead: z.coerce.number().int().min(1).max(365),
  })
  .refine((s) => s.close_hour > s.open_hour, "Closing time must be after opening time.");

export async function saveSettings(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const auth = await staffOrError(true);
  if ("error" in auth) return { ok: false, error: auth.error };

  const parsed = settingsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase
    .from("spa_settings")
    .update({ ...parsed.data, updated_at: new Date().toISOString() })
    .eq("id", 1);
  if (error) return { ok: false, error: friendlyError(error) };

  updateTag(SITE_TAGS.settings);
  refresh();
  revalidatePath("/", "layout");
  return { ok: true, message: "Settings saved." };
}

// ---------------------------------------------------------------------------
// Staff (owner)
// ---------------------------------------------------------------------------

const newStaffSchema = z.object({
  full_name: z.string().trim().min(2, "Enter their name.").max(100),
  email: z.email("Enter a valid email."),
  password: z.string().min(8, "Temporary password must be at least 8 characters."),
  role: z.enum(["owner", "receptionist"]),
});

export async function addStaff(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const auth = await staffOrError(true);
  if ("error" in auth) return { ok: false, error: auth.error };

  const parsed = newStaffSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const v = parsed.data;
  const email = v.email.toLowerCase();

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    return { ok: false, error: STAFF_KEY_ERROR };
  }
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: v.password,
    email_confirm: true,
    user_metadata: { full_name: v.full_name },
  });
  if (error || !data.user) {
    console.warn("Could not create staff account:", error?.status, error?.code, error?.message);
    return { ok: false, error: staffAccountError(error ?? {}) };
  }

  const { error: profileError } = await admin
    .from("profiles")
    .insert({ id: data.user.id, full_name: v.full_name, email, role: v.role });
  if (profileError) {
    await admin.auth.admin.deleteUser(data.user.id);
    return { ok: false, error: friendlyError(profileError) };
  }

  refresh();
  return { ok: true, message: `${v.full_name} can now sign in with ${email}.` };
}

export async function updateStaff(id: string, changes: StaffChange): Promise<ActionResult> {
  const auth = await staffOrError(true);
  if ("error" in auth) return { ok: false, error: auth.error };
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Staff member not found." };
  if (id === auth.staff.id) return { ok: false, error: "You can't change your own access." };
  const parsed = staffChangeSchema.safeParse(changes);
  if (!parsed.success) return { ok: false, error: "Choose a role, or deactivate or reactivate them." };

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(parsed.data).eq("id", id);
  if (error) return { ok: false, error: friendlyError(error) };
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Corporate offers (owner)
// ---------------------------------------------------------------------------

export async function saveCorporateOffer(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const auth = await staffOrError(true);
  if ("error" in auth) return { ok: false, error: auth.error };

  const parsed = corporateOfferSchema.safeParse({
    id: String(formData.get("id") ?? ""),
    companyName: String(formData.get("company_name") ?? ""),
    code: String(formData.get("code") ?? ""),
    discountType: String(formData.get("discount_type") ?? "percent"),
    discountValue: String(formData.get("discount_value") ?? ""),
    maxRedemptions: String(formData.get("max_redemptions") ?? ""),
    expiresAt: String(formData.get("expires_at") ?? ""),
    active: formData.has("id") && String(formData.get("id")) ? formData.get("active") === "on" : true,
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const v = parsed.data;

  const supabase = await createClient();
  const row = {
    company_name: v.companyName,
    code: v.code,
    discount_type: v.discountType,
    discount_value: v.discountValue,
    max_redemptions: v.maxRedemptions,
    expires_at: v.expiresAt,
    active: v.active,
    updated_at: new Date().toISOString(),
  };

  if (v.id) {
    const { error } = await supabase.from("corporate_offers").update(row).eq("id", v.id);
    if (error) return { ok: false, error: friendlyError(error) };
  } else {
    const { error } = await supabase
      .from("corporate_offers")
      .insert({ ...row, created_by: auth.staff.id });
    if (error) return { ok: false, error: friendlyError(error) };
  }

  refresh();
  return { ok: true, message: v.id ? "Corporate offer updated." : "Corporate offer created." };
}

export async function setCorporateOfferActive(id: string, active: boolean): Promise<ActionResult> {
  const auth = await staffOrError(true);
  if ("error" in auth) return { ok: false, error: auth.error };
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Offer not found." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("corporate_offers")
    .update({ active, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return { ok: false, error: friendlyError(error) };

  refresh();
  return { ok: true, message: active ? "Offer reactivated." : "Offer deactivated." };
}
