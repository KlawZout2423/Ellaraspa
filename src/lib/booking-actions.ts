"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getStaff } from "./auth";
import { BRAND, isPlaceholderService } from "./brand";
import { getSettings } from "./data";
import { sendBookingConfirmation } from "./email";
import { friendlyError } from "./format";
import { createClient, createPublicClient } from "./supabase/server";
import { isDateString } from "./time";
import type { Slot } from "./types";

export async function getAvailability(
  date: string,
): Promise<{ ok: true; slots: Slot[] } | { ok: false; error: string }> {
  if (!isDateString(date)) return { ok: false, error: "Please pick a valid date." };
  const { data, error } = await createPublicClient().rpc("get_availability", { p_date: date });
  if (error) return { ok: false, error: friendlyError(error) };
  const now = Date.now();
  return {
    ok: true,
    slots: (data ?? [])
      .map((s: { slot_start: string; remaining: number }) => ({
        start: new Date(s.slot_start).toISOString(),
        remaining: s.remaining,
      }))
      .filter((s: Slot) => new Date(s.start).getTime() > now),
  };
}

const bookingSchema = z.object({
  serviceId: z.uuid({ message: "Please choose a treatment." }),
  startAt: z.iso.datetime({ message: "Please choose a time." }),
  name: z.string().trim().min(2, "Please enter your full name.").max(100),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9 ()-]{7,20}$/, "Please enter a valid phone number."),
  email: z.union([z.literal(""), z.email("Please enter a valid email address.")]),
  notes: z.string().trim().max(500, "Notes must be under 500 characters."),
});

export type BookingInput = z.input<typeof bookingSchema>;
export type BookingResult =
  | { ok: true; reference: string; id: string }
  | { ok: false; error: string; slotTaken?: boolean };

async function create(input: BookingInput, asStaff: boolean): Promise<BookingResult> {
  if (isPlaceholderService(input.serviceId)) {
    return {
      ok: false,
      error: `Online booking for this treatment opens soon. Please call ${BRAND.phone} to book.`,
    };
  }

  const parsed = bookingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const v = parsed.data;

  if (new Date(v.startAt).getTime() <= Date.now()) {
    return {
      ok: false,
      error: "That time has already passed. Please choose an upcoming time.",
      slotTaken: true,
    };
  }

  const supabase = asStaff ? await createClient() : createPublicClient();
  const { data, error } = await supabase.rpc("create_booking", {
    p_service_id: v.serviceId,
    p_start_at: v.startAt,
    p_customer_name: v.name,
    p_customer_phone: v.phone,
    p_customer_email: v.email || null,
    p_notes: v.notes || null,
  });
  if (error) {
    return {
      ok: false,
      error: friendlyError(error),
      slotTaken: /SLOT_(FULL|IN_PAST)/.test(error.message),
    };
  }

  const { reference, id } = data as { reference: string; id: string };

  if (v.email) {
    after(async () => {
      const settings = await getSettings();
      const { data: booking } = await createPublicClient().rpc("get_public_booking", {
        p_reference: reference,
      });
      if (!booking) return;
      await sendBookingConfirmation(
        {
          to: v.email,
          customerName: v.name,
          reference,
          serviceName: booking.service_name,
          price: Number(booking.price),
          startAt: v.startAt,
        },
        settings,
      );
    });
  }

  revalidatePath("/dashboard", "layout");
  return { ok: true, reference, id };
}

export async function createPublicBooking(input: BookingInput): Promise<BookingResult> {
  return create(input, false);
}

export async function createStaffBooking(input: BookingInput): Promise<BookingResult> {
  if (!(await getStaff())) return { ok: false, error: "Please sign in again." };
  return create(input, true);
}
