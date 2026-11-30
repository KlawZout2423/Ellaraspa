import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { getSettings } from "@/lib/data";
import { sendBookingConfirmation } from "@/lib/email";
import {
  callbackFields,
  callbackIsForBooking,
  classifyCallback,
  isPayableAmount,
  type CallbackPayload,
  type PayableBooking,
  type PaymentStatus,
} from "@/lib/payment";
import { fetchHubtelStatus } from "@/lib/payment-gateway";
import { createAdminClient } from "@/lib/supabase/server";

/** Hubtel's documented callback source. An extra layer only: status is always verified below. */
const HUBTEL_CALLBACK_IP = "108.129.40.25";

type AdminClient = Awaited<ReturnType<typeof createAdminClient>>;

type CallbackBooking = {
  reference: string;
  service_name: string;
  price: number | string;
  customer_name: string;
  customer_email: string | null;
  payment_required: boolean;
  payment_status: PaymentStatus;
  payment_client_reference: string | null;
  payment_amount: number | string | null;
  payment_initiated_at: string | null;
  payment_attempts: number;
  status: string;
  start_at: string;
};

type Settlement = {
  outcome: string;
  reference?: string;
  service_name?: string;
  price?: number | string;
  customer_name?: string;
  customer_email?: string | null;
  start_at?: string;
};

const accepted = () => Response.json({ received: true });

function readPayload(value: unknown): CallbackPayload | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as CallbackPayload)
    : null;
}

function requestIps(request: Request): string[] {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",") ?? [];
  const real = request.headers.get("x-real-ip");
  return [...forwarded, ...(real ? [real] : [])]
    .map((ip) => ip.trim().replace(/^::ffff:/, ""))
    .filter(Boolean);
}

function payableBooking(row: CallbackBooking): PayableBooking {
  return {
    reference: row.reference,
    serviceName: row.service_name,
    price: Number(row.price),
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    paymentRequired: row.payment_required,
    paymentStatus: row.payment_status,
    paymentAmount: row.payment_amount === null ? null : Number(row.payment_amount),
    paymentClientReference: row.payment_client_reference,
    paymentInitiatedAt: row.payment_initiated_at,
    attempts: row.payment_attempts,
  };
}

function asPayableBooking(row: CallbackBooking, clientReference: string): PayableBooking {
  return { ...payableBooking(row), paymentClientReference: clientReference };
}

async function settle(
  admin: AdminClient,
  clientReference: string,
  result: "paid" | "failed" | "anomaly",
  fields: ReturnType<typeof callbackFields>,
  amount: number,
): Promise<Settlement | null> {
  const { data, error } = await admin.rpc("settle_booking_payment", {
    p_client_reference: clientReference,
    p_result: result,
    p_transaction_id: fields.transactionId || null,
    p_order_id: fields.orderId || null,
    p_checkout_id: fields.checkoutId || null,
    p_amount: amount,
  });
  if (error) {
    console.warn("Hubtel payment settlement failed:", error.code ?? "unknown");
    return null;
  }
  return (data as Settlement | null) ?? null;
}

function scheduleConfirmationEmail(settled: Settlement, row: CallbackBooking) {
  if (settled.outcome !== "paid") return;
  const to = settled.customer_email ?? row.customer_email;
  if (!to) return;

  // Email failures must never make Hubtel retry a callback that already settled money.
  after(async () => {
    try {
      const settings = await getSettings();
      await sendBookingConfirmation(
        {
          to,
          customerName: settled.customer_name ?? row.customer_name,
          reference: settled.reference ?? row.reference,
          serviceName: settled.service_name ?? row.service_name,
          price: Number(settled.price ?? row.price),
          startAt: settled.start_at ?? row.start_at,
        },
        settings,
      );
    } catch (err) {
      console.warn("Confirmation email skipped:", err instanceof Error ? err.message : "unknown");
    }
  });
}

function refresh(settled: Settlement, row: CallbackBooking) {
  if (!["paid", "failed", "expired", "refunded", "anomaly"].includes(settled.outcome)) return;
  revalidatePath("/dashboard", "layout");
  revalidatePath(`/book/${settled.reference ?? row.reference}`);
}

/** Hubtel posts here. Always 200: retries are harmless and the browser redirect is never trusted. */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return accepted();
  }
  const payload = readPayload(body);
  if (!payload) return accepted();

  const ips = requestIps(request);
  if (ips.length > 0 && !ips.includes(HUBTEL_CALLBACK_IP)) {
    console.warn("Hubtel callback from unexpected IP ignored");
    return accepted();
  }

  const fields = callbackFields(payload);
  const clientReference = fields.clientReference.toUpperCase();
  if (!clientReference) return accepted();

  try {
    const admin = createAdminClient();
    const { data: found, error } = await admin
      .from("bookings")
      .select(
        "reference, service_name, price, customer_name, customer_email, payment_required, payment_status, payment_client_reference, payment_amount, payment_initiated_at, payment_attempts, status, start_at",
      )
      .eq("payment_client_reference", clientReference)
      .maybeSingle();
    if (error || !found) {
      if (error) console.warn("Hubtel callback booking lookup failed:", error.code ?? "unknown");
      return accepted();
    }
    const row = found as CallbackBooking;
    if (!row.payment_required) return accepted();

    const callbackResult = classifyCallback(payload);
    if (callbackResult === "unknown") return accepted();

    // A claimed success with a wrong reference or amount is a review item, never a paid booking.
    if (!callbackIsForBooking(payload, asPayableBooking(row, clientReference))) {
      if (callbackResult === "paid") {
        const flagged = await settle(admin, clientReference, "anomaly", fields, Number(row.payment_amount ?? row.price));
        if (flagged) refresh(flagged, row);
      }
      return accepted();
    }

    // Hubtel's status endpoint is the only source of truth for money received.
    let checked;
    try {
      checked = await fetchHubtelStatus(clientReference);
    } catch (err) {
      console.warn("Hubtel callback status check skipped:", err instanceof Error ? err.message : "unknown");
      return accepted();
    }
    if (checked.result === "unknown") return accepted();

    const amount =
      checked.result === "paid" && isPayableAmount(checked.fields.amount)
        ? checked.fields.amount
        : Number(row.payment_amount ?? row.price);
    const settled = await settle(admin, clientReference, checked.result, checked.fields, amount);
    if (!settled) return accepted();

    refresh(settled, row);
    scheduleConfirmationEmail(settled, row);
    return accepted();
  } catch (err) {
    console.warn("Hubtel callback could not be processed:", err instanceof Error ? err.message : "unknown");
    return accepted();
  }
}
