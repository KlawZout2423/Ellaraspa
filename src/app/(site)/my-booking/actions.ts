"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { friendlyError } from "@/lib/format";
import { createPublicClient } from "@/lib/supabase/server";

export type LookupState = { error: string } | null;

export async function findBooking(_prev: LookupState, formData: FormData): Promise<LookupState> {
  const reference = String(formData.get("reference") ?? "").trim().toUpperCase();
  const phone = String(formData.get("phone") ?? "").trim();
  if (!reference || phone.replace(/\D/g, "").length < 7) {
    return { error: "Enter your booking reference and the phone number you booked with." };
  }

  const normalised = reference.startsWith("EL-") ? reference : `EL-${reference}`;
  const { data, error } = await createPublicClient().rpc("find_booking", {
    p_reference: normalised,
    p_phone: phone,
  });
  if (error) return { error: friendlyError(error) };
  if (!data) {
    return { error: "We couldn't find that booking. Check the reference and phone number, or call us." };
  }
  redirect(`/book/${data}`);
}

export type RequestState = { ok: true } | { ok: false; error: string } | null;

export async function requestBookingChange(_prev: RequestState, formData: FormData): Promise<RequestState> {
  const reference = String(formData.get("reference") ?? "");
  const kind = String(formData.get("kind") ?? "");
  const message = String(formData.get("message") ?? "").slice(0, 500);

  const { error } = await createPublicClient().rpc("request_booking_change", {
    p_reference: reference,
    p_kind: kind,
    p_message: message,
  });
  if (error) return { ok: false, error: friendlyError(error) };
  revalidatePath("/dashboard", "layout");
  revalidatePath(`/book/${reference}`);
  return { ok: true };
}

export type FeedbackState = { ok: true } | { ok: false; error: string } | null;

export async function sendFeedback(_prev: FeedbackState, formData: FormData): Promise<FeedbackState> {
  const reference = String(formData.get("reference") ?? "");
  const rating = Number(formData.get("rating"));
  const comment = String(formData.get("comment") ?? "").slice(0, 1000);
  if (!(rating >= 1 && rating <= 5)) return { ok: false, error: "Please choose a star rating." };

  const { error } = await createPublicClient().rpc("submit_feedback", {
    p_reference: reference,
    p_rating: rating,
    p_comment: comment,
  });
  if (error) return { ok: false, error: friendlyError(error) };
  revalidatePath("/dashboard/feedback");
  return { ok: true };
}
