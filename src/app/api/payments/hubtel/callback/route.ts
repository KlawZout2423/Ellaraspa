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

const STATUS_PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Hubtel payment callback · Elara Spa</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #eef2e8;
         font-family: Calibri, "Segoe UI", Arial, sans-serif; color: #1f2b16; }
  main { max-width: 34rem; margin: 1.5rem; padding: 2.25rem; background: #fff; border-radius: 1rem;
         border: 1px solid #d9dfd0; box-shadow: 0 10px 30px rgba(31, 43, 22, .08); }
  .kicker { margin: 0; font-size: .75rem; letter-spacing: .18em; text-transform: uppercase; color: #956920; font-weight: 700; }
  h1 { margin: .4rem 0 1rem; font-family: Cambria, Georgia, serif; font-size: 1.9rem; line-height: 1.2; }
  .status { display: inline-flex; align-items: center; gap: .5rem; padding: .35rem .8rem; border-radius: 999px;
            background: #e7f1df; color: #2c3b1f; font-weight: 700; }
  .status::before { content: ""; width: .6rem; height: .6rem; border-radius: 50%; background: #4b6234; }
  p { line-height: 1.6; }
  code { font-family: Consolas, monospace; font-size: .9rem; background: #eef2e8; padding: .1rem .35rem; border-radius: .3rem; }
</style>
</head>
<body>
<main>
  <p class="kicker">Elara Spa · Hubtel Online Checkout</p>
  <h1>Payment callback</h1>
  <span class="status">Active</span>
  <p>This address receives payment results from Hubtel. Hubtel sends them as <code>POST</code> requests;
     opening it in a browser only shows this page.</p>
  <p>No booking or payment information is shown here.</p>
</main>
</body>
</html>`;

/** A browser visit gets a plain status page; Hubtel itself only POSTs here. */
export function GET() {
  return new Response(STATUS_PAGE, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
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
