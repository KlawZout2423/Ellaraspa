"use server";

import { revalidatePath } from "next/cache";
import { getStaff } from "./auth";
import { bookingSchema, publicBookingSchema, type BookingInput, type PublicBookingInput } from "./booking-rules";
import { stillBookable } from "./booking-days";
import { BRAND, isPlaceholderService } from "./brand";
import { friendlyError } from "./format";
import { normalizeGhanaPhone } from "./phone";
import { fetchHubtelStatus, startHubtelCheckout } from "./payment-gateway";
import {
  canRetryPayment,
  decidePendingRecovery,
  isPayableAmount,
  paidSettlement,
  paymentClientReference,
  paymentConfig,
  paymentFailureCode,
  paymentStateMessage,
  type PaymentStatus,
} from "./payment";
import { createAdminClient, createClient, createPublicClient } from "./supabase/server";
import { TERMS_VERSION } from "./terms";
import { isDateString } from "./time";
import type { CorporateDiscountPreview, Slot } from "./types";

type SlotRow = { slot_start: string; remaining: number };

/**
 * Release slots held by abandoned checkouts before any availability or booking read.
 * This is the main expiry path: there is deliberately no sub-minute cron on Vercel Hobby.
 */
export async function expireStalePayments(): Promise<void> {
  try {
    await createAdminClient().rpc("expire_unpaid_bookings");
  } catch (err) {
    console.warn("Payment expiry skipped:", err instanceof Error ? err.message : "unknown");
  }
}

async function availability(
  date: string,
  forStaff: boolean,
): Promise<{ ok: true; slots: Slot[] } | { ok: false; error: string }> {
  if (!isDateString(date)) return { ok: false, error: "Please pick a valid date." };
  await expireStalePayments();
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
    p_corporate_code: v.corporateCode ? v.corporateCode.trim().toUpperCase() : null,
  });
  if (error) {
    return {
      ok: false,
      error: friendlyError(error),
      slotTaken: /SLOT_(FULL|IN_PAST)/.test(error.message),
    };
  }

  const { reference, id } = data as { reference: string; id: string };

  // Confirmation email is sent after Hubtel verifies payment, not when the slot is held.
  revalidatePath("/dashboard", "layout");
  return { ok: true, reference, id };
}

export async function createPublicBooking(input: PublicBookingInput): Promise<BookingResult> {
  return create(input, false);
}

export async function createStaffBooking(input: BookingInput): Promise<BookingResult> {
  if (!(await getStaff())) return { ok: false, error: "Please sign in again." };
  if (input.kind === "package") {
    const parsed = bookingSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
    const v = parsed.data;
    if (!stillBookable(v.startAt, Date.now(), true)) {
      return {
        ok: false,
        error: "That time has already passed. Please choose an upcoming time.",
        slotTaken: true,
      };
    }
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("create_staff_package_booking", {
      p_package_id: v.serviceId,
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
    revalidatePath("/dashboard", "layout");
    return { ok: true, reference, id };
  }
  return create(input, true);
}

export type CorporatePreviewResult =
  | { ok: true; preview: CorporateDiscountPreview }
  | { ok: false; error: string };

/** Server-side corporate discount preview; `create_booking` recalculates under a row lock. */
export async function previewCorporateDiscount(input: {
  serviceId: string;
  code: string;
  phone?: string;
}): Promise<CorporatePreviewResult> {
  const code = input.code.trim().toUpperCase();
  if (!code) return { ok: false, error: friendlyError({ message: "DISCOUNT_CODE_REQUIRED" }) };
  if (isPlaceholderService(input.serviceId)) {
    return { ok: false, error: friendlyError({ message: "SERVICE_UNAVAILABLE" }) };
  }
  const normalizedPhone = input.phone ? normalizeGhanaPhone(input.phone) : null;
  const { data, error } = await createPublicClient().rpc("preview_corporate_discount", {
    p_service_id: input.serviceId,
    p_code: code,
    p_customer_phone: normalizedPhone ?? (input.phone?.trim() || null),
  });
  if (error) return { ok: false, error: friendlyError(error) };
  return { ok: true, preview: data as CorporateDiscountPreview };
}

// ---------------------------------------------------------------------------
// Hubtel payment
// ---------------------------------------------------------------------------

export type PaymentActionResult =
  | {
      ok: true;
      status: PaymentStatus;
      paymentRequired: boolean;
      message: string;
      checkoutUrl?: string;
    }
  | {
      ok: false;
      error: string;
      status?: PaymentStatus;
      paymentRequired?: boolean;
    };

type PaymentRow = {
  reference: string;
  service_name: string;
  price: number | string;
  customer_email: string | null;
  payment_required: boolean;
  payment_status: PaymentStatus;
  payment_client_reference: string | null;
  payment_checkout_url: string | null;
  payment_amount: number | string | null;
  payment_initiated_at: string | null;
  payment_attempts: number;
  status: string;
  start_at: string;
};

type SupabaseAdmin = Awaited<ReturnType<typeof createAdminClient>>;

async function readPaymentRow(reference: string, admin: SupabaseAdmin): Promise<PaymentRow | null> {
  const { data } = await admin
    .from("bookings")
    .select(
      "reference, service_name, price, customer_email, payment_required, payment_status, payment_client_reference, payment_checkout_url, payment_amount, payment_initiated_at, payment_attempts, status, start_at",
    )
    .eq("reference", reference.trim().toUpperCase())
    .maybeSingle();
  return (data as PaymentRow | null) ?? null;
}

function paymentFailure(error: { message?: string } | string, row?: PaymentRow | null): PaymentActionResult {
  const message = typeof error === "string" ? error : friendlyError(error);
  return {
    ok: false,
    error: message,
    ...(row ? { status: row.payment_status, paymentRequired: row.payment_required } : {}),
  };
}

/** Starts (or retries) hosted checkout. The booking stays unpaid until Hubtel verifies money. */
export async function startBookingPayment(reference: string): Promise<PaymentActionResult> {
  try {
    paymentConfig();
  } catch {
    return paymentFailure("HUBTEL_NOT_CONFIGURED");
  }

  let row: PaymentRow | null = null;
  try {
    const admin = createAdminClient();
    row = await readPaymentRow(reference, admin);
    if (!row) return paymentFailure("PAYMENT_NOT_FOUND");
    if (!row.payment_required) return paymentFailure("PAYMENT_NOT_AVAILABLE", row);
    if (
      row.status !== "confirmed" ||
      row.payment_status === "expired" ||
      new Date(row.start_at).getTime() <= Date.now()
    ) {
      return paymentFailure("PAYMENT_WINDOW_CLOSED", row);
    }
    if (row.payment_status === "pending") {
      if (!row.payment_client_reference) {
        return paymentFailure("PAYMENT_ALREADY_STARTED", row);
      }
      let checked;
      try {
        checked = await fetchHubtelStatus(row.payment_client_reference);
      } catch {
        return paymentFailure("PAYMENT_ALREADY_STARTED", row);
      }
      const decision = decidePendingRecovery({
        result: checked.result,
        notFound: checked.notFound,
        reachable: checked.reachable,
        checkoutUrl: row.payment_checkout_url,
      });
      if (decision.action === "settle_paid") {
        const paid = paidSettlement(checked.fields.amount, Number(row.payment_amount ?? row.price));
        await admin.rpc("settle_booking_payment", {
          p_client_reference: row.payment_client_reference,
          p_result: paid.result,
          p_transaction_id: checked.fields.transactionId || null,
          p_order_id: checked.fields.orderId || null,
          p_checkout_id: checked.fields.checkoutId || null,
          p_amount: paid.amount,
        });
        row = (await readPaymentRow(reference, admin)) ?? row;
        revalidatePath(`/book/${row.reference}`);
        revalidatePath("/dashboard", "layout");
        return {
          ok: true,
          status: row.payment_status,
          paymentRequired: true,
          message: paymentStateMessage(row.payment_status, true),
        };
      }
      if (decision.action === "resume_url") {
        return {
          ok: true,
          status: "pending",
          paymentRequired: true,
          message: paymentStateMessage("pending", true),
          checkoutUrl: decision.checkoutUrl,
        };
      }
      if (decision.action === "refuse") {
        return paymentFailure("PAYMENT_ALREADY_STARTED", row);
      }
      // Confirmed unpaid or 404 (never created): settle old attempt as failed before retrying.
      const { error: settleOldError } = await admin.rpc("settle_booking_payment", {
        p_client_reference: row.payment_client_reference,
        p_result: "failed",
      });
      if (settleOldError) {
        return paymentFailure("PAYMENT_ALREADY_STARTED", row);
      }
      row = (await readPaymentRow(reference, admin)) ?? row;
    }

    if (!canRetryPayment(row.payment_status)) {
      return paymentFailure("PAYMENT_ALREADY_STARTED", row);
    }

    const amount = Number(row.price);
    if (!isPayableAmount(amount)) return paymentFailure("PAYMENT_PRICE_INVALID", row);

    const clientReference = paymentClientReference(row.reference, Number(row.payment_attempts) + 1);
    const { data, error } = await admin.rpc("begin_booking_payment", {
      p_reference: row.reference,
      p_client_reference: clientReference,
      p_amount: amount,
    });
    if (error) return paymentFailure(error, row);
    const begun = data as { client_reference: string; service_name?: string };

    try {
      const checkout = await startHubtelCheckout({
        reference: row.reference,
        serviceName: begun.service_name || row.service_name,
        amount,
        clientReference: begun.client_reference,
      });
      if (checkout.checkoutId || checkout.checkoutUrl) {
        const { data: recorded, error: recordError } = await admin.rpc("record_booking_checkout", {
          p_client_reference: begun.client_reference,
          p_checkout_id: checkout.checkoutId || "",
          p_checkout_url: checkout.checkoutUrl,
        });
        if (recordError || recorded !== true) {
          console.warn(
            "Could not store Hubtel checkout:",
            recordError?.message ?? "no matching pending row",
          );
        }
      }
      return {
        ok: true,
        status: "pending",
        paymentRequired: true,
        message: paymentStateMessage("pending", true),
        checkoutUrl: checkout.checkoutUrl,
      };
    } catch (err) {
      // A failed checkout must not leave a pending hold the guest cannot retry.
      const { error: settleError } = await admin.rpc("settle_booking_payment", {
        p_client_reference: begun.client_reference,
        p_result: "failed",
      });
      if (settleError) {
        console.error("Could not settle failed checkout:", settleError.message, {
          reference: row.reference,
        });
      }
      return paymentFailure(paymentFailureCode(err), row);
    }
  } catch (err) {
    // Admin client, lookup, or unexpected server failure: never reject the action.
    console.error("Payment start failed:", err instanceof Error ? err.message : "unknown", { reference });
    return paymentFailure(paymentFailureCode(err), row);
  }
}

/** Public read of a booking's payment state; Hubtel is queried for stale pending rows. */
export async function getPaymentStatus(reference: string): Promise<PaymentActionResult> {
  const admin = createAdminClient();
  let row = await readPaymentRow(reference, admin);
  if (!row) return paymentFailure("PAYMENT_NOT_FOUND");

  if (!row.payment_required) {
    return {
      ok: true,
      status: "none",
      paymentRequired: false,
      message: paymentStateMessage("none", false),
    };
  }

  const canCheckPending =
    row.payment_status === "pending" && Boolean(row.payment_client_reference);

  if (canCheckPending && row.payment_client_reference) {
    const before = row.payment_status;
    try {
      const checked = await fetchHubtelStatus(row.payment_client_reference);
      const settledResult =
        checked.result !== "unknown"
          ? checked.result
          : checked.reachable && checked.notFound
            ? "failed"
            : null;
      if (settledResult) {
        const expected = Number(row.payment_amount ?? row.price);
        const settlement =
          settledResult === "paid"
            ? paidSettlement(checked.fields.amount, expected)
            : { result: settledResult, amount: expected };
        const { error: settleError } = await admin.rpc("settle_booking_payment", {
          p_client_reference: row.payment_client_reference,
          p_result: settlement.result,
          p_transaction_id: checked.fields.transactionId || null,
          p_order_id: checked.fields.orderId || null,
          p_checkout_id: checked.fields.checkoutId || null,
          p_amount: settlement.amount,
        });
        if (settleError) {
          console.warn("Payment status settlement failed:", settleError.message);
        }
      }
    } catch (err) {
      console.warn("Payment status check skipped:", err instanceof Error ? err.message : "unknown");
    }
    row = (await readPaymentRow(reference, admin)) ?? row;
    if (row.payment_status !== before) {
      revalidatePath(`/book/${row.reference}`);
      revalidatePath("/dashboard", "layout");
    }
  }

  return {
    ok: true,
    status: row.payment_status,
    paymentRequired: row.payment_required,
    message: paymentStateMessage(row.payment_status, row.payment_required),
  };
}
