import "server-only";

import {
  basicAuth,
  callbackFields,
  checkoutDescription,
  checkoutIdFromResponse,
  checkoutUrlFromResponse,
  classifyStatus,
  HUBTEL_TIMEOUT_MS,
  paymentConfig,
  paymentEndpoints,
  redactPayment,
} from "./payment.ts";
import { hubtelFetch } from "./hubtel-fetch.ts";

export type HubtelStatusResult = {
  result: "paid" | "failed" | "unknown";
  /** True when Hubtel explicitly returned 404 (never saw this clientReference). */
  notFound: boolean;
  /** True when Hubtel answered cleanly (2xx or 404) rather than timing out or 5xx. */
  reachable: boolean;
  fields: ReturnType<typeof callbackFields>;
};

function headers(config: ReturnType<typeof paymentConfig>) {
  return {
    Authorization: basicAuth(config),
    "Content-Type": "application/json",
  };
}

/** Creates Hubtel's hosted checkout. Keys stay on the server; only the returned URL goes to the browser. */
export async function startHubtelCheckout(input: {
  reference: string;
  serviceName: string;
  amount: number;
  clientReference: string;
}): Promise<{ checkoutUrl: string; checkoutId: string }> {
  const config = paymentConfig();
  const endpoints = paymentEndpoints(config);
  const response = await fetch(endpoints.checkout, {
    method: "POST",
    headers: headers(config),
    signal: AbortSignal.timeout(HUBTEL_TIMEOUT_MS),
    body: JSON.stringify({
      totalAmount: input.amount,
      description: checkoutDescription(input.serviceName),
      callbackUrl: endpoints.callback,
      returnUrl: endpoints.returnUrl(input.reference),
      cancellationUrl: endpoints.cancellationUrl(input.reference),
      merchantAccountNumber: config.merchantAccountNumber,
      clientReference: input.clientReference,
    }),
  });
  const payload: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.warn("Hubtel checkout failed:", response.status);
    throw new Error("PAYMENT_START_FAILED");
  }
  const checkoutUrl = checkoutUrlFromResponse(payload);
  if (!checkoutUrl) throw new Error("PAYMENT_START_FAILED");
  return { checkoutUrl, checkoutId: checkoutIdFromResponse(payload) };
}

/** Hubtel is the only source of payment truth. Never trust the browser redirect or a POST alone. */
export async function fetchHubtelStatus(clientReference: string): Promise<HubtelStatusResult> {
  const config = paymentConfig();
  const endpoints = paymentEndpoints(config);
  const url = `${endpoints.status}?clientReference=${encodeURIComponent(clientReference)}`;
  const response = await hubtelFetch(url, {
    headers: headers(config),
    cache: "no-store",
    signal: AbortSignal.timeout(HUBTEL_TIMEOUT_MS),
  });
  if (response.status === 404) {
    return { result: "unknown", notFound: true, reachable: true, fields: callbackFields({}) };
  }
  const payload: unknown = await response.json().catch(() => ({}));
  console.info("Hubtel status check:", response.status, JSON.stringify(redactPayment(payload)));
  if (!response.ok) {
    console.warn("Hubtel status check failed:", response.status);
    return { result: "unknown", notFound: false, reachable: false, fields: callbackFields({}) };
  }
  return {
    result: classifyStatus(payload as Record<string, unknown>),
    notFound: false,
    reachable: true,
    fields: callbackFields(payload as Record<string, unknown>),
  };
}

/** Owner-approved refund. A failure throws and leaves the booking untouched. */
export async function requestHubtelRefund(orderId: string, amount: number): Promise<void> {
  const config = paymentConfig();
  const endpoints = paymentEndpoints(config);
  const response = await hubtelFetch(endpoints.refund(orderId), {
    method: "POST",
    headers: headers(config),
    signal: AbortSignal.timeout(HUBTEL_TIMEOUT_MS),
    body: JSON.stringify({ amount, reason: "Booking cancelled by Elara Spa" }),
  });
  if (!response.ok) {
    console.warn("Hubtel refund failed:", response.status);
    throw new Error("REFUND_FAILED");
  }
}
