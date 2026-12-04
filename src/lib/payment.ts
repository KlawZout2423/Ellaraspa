/** Pure payment rules and server-only Hubtel configuration. No `server-only` import: tests load this module. */

export const PAYMENT_WINDOW_MINUTES = 15;
export const STATUS_CHECK_AFTER_MINUTES = 5;
export const HUBTEL_TIMEOUT_MS = 12_000;

export const PAYMENT_STATUSES = [
  "none",
  "pending",
  "paid",
  "failed",
  "expired",
  "refunded",
  "anomaly",
] as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/** A checkout may only start from a state where no attempt is still live. */
export function canRetryPayment(status: PaymentStatus): boolean {
  return status === "none" || status === "failed";
}

/** A thrown action must still produce a stable, friendly error code. */
export function paymentFailureCode(error: unknown): string {
  if (error instanceof Error && error.message.trim()) return error.message.trim();
  if (typeof error === "string" && error.trim()) return error.trim();
  return "PAYMENT_START_FAILED";
}

export type PaymentConfig = {
  apiId: string;
  apiKey: string;
  merchantAccountNumber: string;
  siteUrl: string;
};

export type PayableBooking = {
  reference: string;
  serviceName: string;
  price: number;
  customerName: string;
  customerEmail: string | null;
  paymentRequired: boolean;
  paymentStatus: PaymentStatus;
  paymentAmount: number | null;
  paymentClientReference: string | null;
  paymentInitiatedAt: string | null;
  attempts: number;
};

export type CallbackPayload = Record<string, unknown>;

const SITE_FALLBACK = "https://www.myelaraspa.com";

/** Server-only credentials. Never call this from a Client Component. */
export function paymentConfig(env: NodeJS.ProcessEnv = process.env): PaymentConfig {
  const apiId = env.HUBTEL_API_ID?.trim() ?? "";
  const apiKey = env.HUBTEL_API_KEY?.trim() ?? "";
  const merchantAccountNumber = env.HUBTEL_MERCHANT_ACCOUNT_NUMBER?.trim() ?? "";
  if (!apiId || !apiKey || !merchantAccountNumber) {
    throw new Error("HUBTEL_NOT_CONFIGURED");
  }
  return {
    apiId,
    apiKey,
    merchantAccountNumber,
    siteUrl: (env.NEXT_PUBLIC_SITE_URL || SITE_FALLBACK).replace(/\/$/, ""),
  };
}

export function basicAuth(config: PaymentConfig): string {
  return `Basic ${Buffer.from(`${config.apiId}:${config.apiKey}`).toString("base64")}`;
}

/** Hubtel allows 32 characters and needs a fresh reference after a failed attempt. */
export function paymentClientReference(reference: string, attempt: number): string {
  const base = reference.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 32);
  const suffix = attempt > 1 ? `-${attempt}` : "";
  return `${base.slice(0, 32 - suffix.length)}${suffix}`;
}

/** Hubtel accepts amounts with at most two decimal places. */
export function isPayableAmount(amount: unknown): amount is number {
  return (
    typeof amount === "number" &&
    Number.isFinite(amount) &&
    amount > 0 &&
    Math.round(amount * 100) === amount * 100 &&
    amount <= 9_999_999_999.99
  );
}

function field(obj: unknown, ...names: string[]): unknown {
  if (!obj || typeof obj !== "object") return undefined;
  const record = obj as Record<string, unknown>;
  for (const name of names) {
    const value = record[name];
    if (value !== undefined && value !== null && value !== "") return value;
  }
  return undefined;
}

/** The callback wraps the useful fields in `Data`; some payloads are flat. */
export function callbackFields(payload: CallbackPayload) {
  const data = field(payload, "Data", "data");
  return {
    clientReference: String(field(payload, "ClientReference", "clientReference", "ClientReference")
      ?? field(data, "ClientReference", "clientReference") ?? ""),
    amount: Number(field(data, "Amount", "amount") ?? field(payload, "Amount", "amount") ?? 0),
    transactionId: String(field(data, "TransactionId", "transactionId")
      ?? field(payload, "TransactionId", "transactionId") ?? ""),
    orderId: String(field(data, "OrderId", "OrderID", "orderId", "SalesInvoiceId", "salesInvoiceId")
      ?? field(payload, "OrderId", "OrderID", "orderId") ?? ""),
    checkoutId: String(field(data, "CheckoutId", "checkoutId")
      ?? field(payload, "CheckoutId", "checkoutId") ?? ""),
  };
}

export type CallbackResult = "paid" | "failed" | "unknown";

/** Online Checkout uses ResponseCode/Status; Direct Receive Money uses ResponseCode/Message. */
export function classifyCallback(payload: CallbackPayload): CallbackResult {
  const code = String(field(payload, "ResponseCode", "responseCode") ?? "").toUpperCase();
  const status = String(field(payload, "Status", "status") ?? "").toUpperCase();
  if (code === "0000" || status === "SUCCESS" || status === "PAID") return "paid";
  if (status === "FAILED" || status === "CANCELLED" || code === "2001") return "failed";
  return "unknown";
}

/** Money must land on the right booking for exactly the price we asked for. */
export function callbackIsForBooking(payload: CallbackPayload, booking: PayableBooking): boolean {
  const fields = callbackFields(payload);
  const reference = fields.clientReference.toUpperCase();
  const expected = (booking.paymentClientReference ?? "").toUpperCase();
  const amount = Math.round(fields.amount * 100);
  const expectedAmount = Math.round((booking.paymentAmount ?? 0) * 100);
  return Boolean(reference && reference === expected && amount > 0 && amount === expectedAmount);
}

/** Hubtel's initiate response puts the hosted URL in `data`, with varying capitalisation. */
export function checkoutUrlFromResponse(payload: unknown): string {
  const data = field(payload, "Data", "data");
  const url = field(data, "CheckoutUrl", "checkoutUrl", "checkoutURL")
    ?? field(payload, "CheckoutUrl", "checkoutUrl", "checkoutURL");
  return typeof url === "string" && /^https:\/\//i.test(url.trim()) ? url.trim() : "";
}

/** Hubtel's initiate response also returns the checkout id we keep for support. */
export function checkoutIdFromResponse(payload: unknown): string {
  const data = field(payload, "Data", "data");
  const id = field(data, "CheckoutId", "checkoutId", "checkoutID")
    ?? field(payload, "CheckoutId", "checkoutId", "checkoutID");
  return typeof id === "string" ? id.trim() : "";
}

/** Hubtel rejects special characters in the checkout description. */
export function checkoutDescription(serviceName: string): string {
  const clean = serviceName
    .replace(/[^A-Za-z0-9 ,.'-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 78);
  return `Elara Spa - ${clean || "Treatment"}`;
}

/** Short, actionable guest copy for every payment state. */
export function paymentStateMessage(status: PaymentStatus, paymentRequired: boolean): string {
  if (!paymentRequired) return "Payment is taken at the spa after your treatment.";
  switch (status) {
    case "none":
      return "Payment hasn't been started yet. Please pay now to confirm your booking.";
    case "pending":
      return "Payment is being confirmed. Please keep this page open for a moment.";
    case "paid":
      return "Paid at booking. We look forward to welcoming you.";
    case "failed":
      return "Payment didn't go through. Please try again.";
    case "expired":
      return "The payment time has passed. Please choose another time and book again.";
    case "refunded":
      return "This payment was refunded. Please contact us.";
    case "anomaly":
      return "We're checking your payment. Please don't pay again; contact us.";
  }
}

export function paymentEndpoints(config: PaymentConfig) {
  const account = encodeURIComponent(config.merchantAccountNumber);
  return {
    checkout: "https://payproxyapi.hubtel.com/items/initiate",
    status: `https://api-txnstatus.hubtel.com/transactions/${account}/status`,
    refund: (orderId: string) =>
      `https://refund-api.hubtel.com/refund/${account}/order/${encodeURIComponent(orderId)}`,
    callback: `${config.siteUrl}/api/payments/hubtel/callback`,
    returnUrl: (reference: string) => `${config.siteUrl}/book/${encodeURIComponent(reference)}?payment=returned`,
    cancellationUrl: (reference: string) =>
      `${config.siteUrl}/book/${encodeURIComponent(reference)}?payment=cancelled`,
  };
}

/** Result of a Hubtel status lookup, normalised for our settlement RPC. */
export function classifyStatus(payload: CallbackPayload): CallbackResult {
  const status = String(field(payload, "Status", "status") ?? field(field(payload, "Data", "data"), "Status", "status") ?? "").toUpperCase();
  const code = String(field(payload, "ResponseCode", "responseCode") ?? "").toUpperCase();
  if (code === "0000" && (status === "PAID" || status === "SUCCESS")) return "paid";
  if (status === "UNPAID" || code === "2001") return "failed";
  return "unknown";
}

export type PendingRecoveryAction =
  | { action: "settle_paid" }
  | { action: "retry_new" }
  | { action: "resume_url"; checkoutUrl: string }
  | { action: "refuse" };

/**
 * Status-first recovery when a booking is stuck in `pending`:
 * - paid -> settle as paid
 * - failed or 404 (notFound) -> settle old attempt as failed, then start a new reference
 * - reachable pending with a stored checkout URL -> resume that same checkout URL
 * - unreachable / Hubtel error -> refuse to create a new reference
 */
export function decidePendingRecovery(input: {
  result: CallbackResult;
  notFound: boolean;
  reachable: boolean;
  checkoutUrl: string | null;
}): PendingRecoveryAction {
  if (input.result === "paid") return { action: "settle_paid" };
  if (input.result === "failed" || (input.reachable && input.notFound)) return { action: "retry_new" };
  if (input.reachable && input.checkoutUrl) {
    return { action: "resume_url", checkoutUrl: input.checkoutUrl };
  }
  return { action: "refuse" };
}
