import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { getSettings } from "@/lib/data";
import { sendBookingConfirmation } from "@/lib/email";
import {
  callbackFields,
  classifyCallback,
  decideCallbackSettlement,
  redactPayment,
  type CallbackPayload,
  type PaymentStatus,
} from "@/lib/payment";
import { fetchHubtelStatus, type HubtelStatusResult } from "@/lib/payment-gateway";
import { createAdminClient } from "@/lib/supabase/server";

/** Hubtel's documented callback source. Required before a callback alone can settle a payment. */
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

type PaymentIds = { transactionId: string; orderId: string; checkoutId: string };

async function settle(
  admin: AdminClient,
  clientReference: string,
  result: "paid" | "failed" | "anomaly",
  fields: PaymentIds,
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
  // Kept so we can show Hubtel exactly what arrived; personal details are removed first.
  console.info("Hubtel callback received:", JSON.stringify(redactPayment(payload)));

  const ips = requestIps(request);
  if (ips.length > 0 && !ips.includes(HUBTEL_CALLBACK_IP)) {
    console.warn("Hubtel callback from unexpected IP ignored");
    return accepted();
  }
  const fromHubtelIp = ips.includes(HUBTEL_CALLBACK_IP);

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

    // The callback's own amount can include Hubtel's charges, so it only prompts the status check.
    let checked: HubtelStatusResult | null = null;
    try {
      checked = await fetchHubtelStatus(clientReference);
    } catch (err) {
      console.warn("Hubtel callback status check failed:", err instanceof Error ? err.message : "unknown");
    }

    const decision = decideCallbackSettlement({
      callback: callbackResult,
      callbackAmount: fields.amount,
      status: checked && {
        result: checked.result,
        amount: checked.fields.amount,
        reachable: checked.reachable,
        notFound: checked.notFound,
      },
      fromHubtelIp,
      expected: Number(row.payment_amount ?? row.price),
    });
    if (!decision) return accepted();

    // Status Check carries no order id, and refunds need the one the callback sent.
    const ids: PaymentIds = {
      transactionId: checked?.fields.transactionId || fields.transactionId,
      orderId: checked?.fields.orderId || fields.orderId,
      checkoutId: checked?.fields.checkoutId || fields.checkoutId,
    };
    const settled = await settle(admin, clientReference, decision.result, ids, decision.amount);
    if (!settled) return accepted();

    refresh(settled, row);
    scheduleConfirmationEmail(settled, row);
    return accepted();
  } catch (err) {
    console.warn("Hubtel callback could not be processed:", err instanceof Error ? err.message : "unknown");
    return accepted();
  }
}
