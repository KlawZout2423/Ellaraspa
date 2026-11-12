"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { getStaff } from "./auth";
import { bookingSchema, publicBookingSchema, type BookingInput, type PublicBookingInput } from "./booking-rules";
import { stillBookable } from "./booking-days";
import { BRAND, isPlaceholderService } from "./brand";
import { getSettings } from "./data";
import { sendBookingConfirmation } from "./email";
import { friendlyError } from "./format";
import { createClient, createPublicClient } from "./supabase/server";
import { TERMS_VERSION } from "./terms";
import { isDateString } from "./time";
import type { Slot } from "./types";

type SlotRow = { slot_start: string; remaining: number };

async function availability(
  date: string,
  forStaff: boolean,
): Promise<{ ok: true; slots: Slot[] } | { ok: false; error: string }> {
  if (!isDateString(date)) return { ok: false, error: "Please pick a valid date." };
  // Signed-in staff also get the hour under way, for walk-ins; the database decides who is staff.
  const supabase = forStaff ? await createClient() : createPublicClient();
  const { data, error } = await supabase.rpc("get_availability", { p_date: date });
  if (error) return { ok: false, error: friendlyError(error) };
  const now = Date.now();
  return {
    ok: true,
    slots: ((data ?? []) as SlotRow[])
      .map((s) => ({ start: new Date(s.slot_start).toISOString(), remaining: s.remaining }))
      .filter((s) => stillBookable(s.start, now, forStaff)),
  };
}

export async function getAvailability(date: string) {
  return availability(date, false);
}

/** For the dashboard: includes the hour under way, so reception can book a walk-in into it. */
export async function getStaffAvailability(date: string) {
  if (!(await getStaff())) return { ok: false as const, error: "Please sign in again." };
  return availability(date, true);
}

export type BookingResult =
  | { ok: true; reference: string; id: string }
  | { ok: false; error: string; slotTaken?: boolean };

async function create(input: BookingInput | PublicBookingInput, asStaff: boolean): Promise<BookingResult> {
  if (isPlaceholderService(input.serviceId)) {
    return {
      ok: false,
      error: `Online booking for this treatment opens soon. Please call ${BRAND.phone} to book.`,
    };
  }

  const parsed = (asStaff ? bookingSchema : publicBookingSchema).safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const v = parsed.data;

  if (!stillBookable(v.startAt, Date.now(), asStaff)) {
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
    p_terms_version: asStaff ? null : TERMS_VERSION,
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

export async function createPublicBooking(input: PublicBookingInput): Promise<BookingResult> {
  return create(input, false);
}

export async function createStaffBooking(input: BookingInput): Promise<BookingResult> {
  if (!(await getStaff())) return { ok: false, error: "Please sign in again." };
  return create(input, true);
}
