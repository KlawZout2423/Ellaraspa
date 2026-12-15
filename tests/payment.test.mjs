import test from "node:test";
import assert from "node:assert/strict";
import {
  PAYMENT_STATUSES,
  canRetryPayment,
  callbackFields,
  classifyCallback,
  classifyStatus,
  checkoutDescription,
  checkoutIdFromResponse,
  checkoutUrlFromResponse,
  decideCallbackSettlement,
  decidePendingRecovery,
  hubtelProxyUrl,
  isPayableAmount,
  paidSettlement,
  paymentClientReference,
  paymentConfig,
  paymentEndpoints,
  paymentFailureCode,
  paymentStateMessage,
  redactPayment,
} from "../src/lib/payment.ts";

test("client references stay unique per attempt and within 32 characters", () => {
  assert.equal(paymentClientReference("el-7kq2m9xa", 1), "EL7KQ2M9XA");
  assert.equal(paymentClientReference("EL-7KQ2M9XA", 2), "EL7KQ2M9XA-2");
  assert.equal(paymentClientReference("EL-7KQ2M9XA", 12), "EL7KQ2M9XA-12");
  assert.notEqual(paymentClientReference("EL-7KQ2M9XA", 1), paymentClientReference("EL-7KQ2M9XA", 2));
  assert.ok(paymentClientReference("EL-7KQ2M9XA".repeat(5), 2).length <= 32);
});

test("only positive two-decimal amounts can be charged", () => {
  assert.equal(isPayableAmount(200), true);
  assert.equal(isPayableAmount(0.5), true);
  assert.equal(isPayableAmount(0), false);
  assert.equal(isPayableAmount(-1), false);
  assert.equal(isPayableAmount(Number.NaN), false);
  assert.equal(isPayableAmount(1.005), false);
  assert.equal(isPayableAmount("200"), false);
});

test("callback classification reads Hubtel's success and failure codes", () => {
  assert.equal(classifyCallback({ ResponseCode: "0000", Message: "success" }), "paid");
  assert.equal(classifyCallback({ ResponseCode: "0000", Status: "Success" }), "paid");
  assert.equal(classifyCallback({ ResponseCode: "2001", Message: "failed" }), "failed");
  assert.equal(classifyCallback({ Status: "Cancelled" }), "failed");
  assert.equal(classifyCallback({ ResponseCode: "0001" }), "unknown");
  assert.equal(classifyCallback({}), "unknown");
});

test("status lookup uses the Paid/Unpaid response", () => {
  assert.equal(classifyStatus({ responseCode: "0000", data: { status: "Paid" } }), "paid");
  assert.equal(classifyStatus({ responseCode: "0000", data: { status: "Unpaid" } }), "failed");
  assert.equal(classifyStatus({ responseCode: "0000", data: { status: "Pending" } }), "unknown");
});

test("Hubtel's charges on top of the price still pay the booking; less than the price never does", () => {
  assert.deepEqual(paidSettlement(120, 120), { result: "paid", amount: 120 });
  assert.deepEqual(paidSettlement(121.8, 120), { result: "paid", amount: 120 });
  assert.deepEqual(paidSettlement(119.99, 120), { result: "anomaly", amount: 119.99 });
  // Status Check is Hubtel's own answer for our fixed-price checkout: a missing amount is not a mismatch.
  assert.deepEqual(paidSettlement(0, 120), { result: "paid", amount: 120 });
});

test("a callback is only a prompt: Hubtel's Status Check decides when it answers", () => {
  const base = { callback: "paid", callbackAmount: 121.8, fromHubtelIp: true, expected: 120 };
  const status = (result, amount = 120, extra = {}) => ({ result, amount, reachable: true, notFound: false, ...extra });

  assert.deepEqual(decideCallbackSettlement({ ...base, status: status("paid") }), { result: "paid", amount: 120 });
  assert.deepEqual(decideCallbackSettlement({ ...base, status: status("paid", 121.8) }), { result: "paid", amount: 120 });
  // The callback's own amount no longer flags a payment Hubtel confirms.
  assert.deepEqual(
    decideCallbackSettlement({ ...base, callbackAmount: 0, status: status("paid") }),
    { result: "paid", amount: 120 },
  );
  assert.deepEqual(decideCallbackSettlement({ ...base, status: status("paid", 100) }), { result: "anomaly", amount: 100 });
  assert.deepEqual(decideCallbackSettlement({ ...base, status: status("failed", 0) }), { result: "failed", amount: 120 });
  // Hubtel answered but has no result yet, or has never seen the reference: wait.
  assert.equal(decideCallbackSettlement({ ...base, status: status("unknown") }), null);
  assert.equal(decideCallbackSettlement({ ...base, status: status("unknown", 0, { notFound: true }) }), null);
});

test("when Status Check cannot be reached, only a covering success from Hubtel's IP is trusted", () => {
  const down = { result: "unknown", amount: 0, reachable: false, notFound: false };
  const base = { callback: "paid", callbackAmount: 121.8, fromHubtelIp: true, expected: 120 };

  assert.deepEqual(decideCallbackSettlement({ ...base, status: down }), { result: "paid", amount: 120 });
  assert.deepEqual(decideCallbackSettlement({ ...base, status: null }), { result: "paid", amount: 120 });
  assert.deepEqual(
    decideCallbackSettlement({ ...base, callbackAmount: 100, status: down }),
    { result: "anomaly", amount: 100 },
  );
  assert.deepEqual(
    decideCallbackSettlement({ ...base, callbackAmount: 0, status: down }),
    { result: "anomaly", amount: 120 },
  );
  assert.equal(decideCallbackSettlement({ ...base, fromHubtelIp: false, status: down }), null);
  assert.equal(decideCallbackSettlement({ ...base, callback: "failed", status: down }), null);
});

test("Hubtel's whitelisted calls use the Fixie proxy only when a valid proxy URL is set", () => {
  assert.equal(hubtelProxyUrl({}), null);
  assert.equal(hubtelProxyUrl({ FIXIE_URL: "   " }), null);
  assert.equal(hubtelProxyUrl({ FIXIE_URL: "not a url" }), null);
  assert.equal(hubtelProxyUrl({ FIXIE_URL: "ftp://user:pass@proxy.example:21" }), null);
  assert.equal(
    hubtelProxyUrl({ FIXIE_URL: " http://fixie:secret@proxy.example:80 " }),
    "http://fixie:secret@proxy.example:80",
  );
});

test("logged Hubtel payloads keep amounts and references but hide personal details", () => {
  const payload = {
    ResponseCode: "0000",
    Data: {
      ClientReference: "ELPA9BCZGP",
      Amount: 121.8,
      CustomerPhoneNumber: "233241234567",
      CustomerName: "Ama Mensah",
      PaymentDetails: { MobileMoneyNumber: "233241234567", Channel: "mtn-gh" },
      Items: [{ Email: "ama@example.com", Qty: 1 }],
    },
  };
  assert.deepEqual(redactPayment(payload), {
    ResponseCode: "0000",
    Data: {
      ClientReference: "ELPA9BCZGP",
      Amount: 121.8,
      CustomerPhoneNumber: "[redacted]",
      CustomerName: "[redacted]",
      PaymentDetails: { MobileMoneyNumber: "[redacted]", Channel: "mtn-gh" },
      Items: [{ Email: "[redacted]", Qty: 1 }],
    },
  });
  assert.equal(redactPayment("plain"), "plain");
});

test("callback fields come from the Data wrapper", () => {
  const fields = callbackFields({
    ResponseCode: "0000",
    Data: { ClientReference: "EL-1", Amount: 45, TransactionId: "tx", OrderId: "ord", CheckoutId: "co" },
  });
  assert.equal(fields.clientReference, "EL-1");
  assert.equal(fields.amount, 45);
  assert.equal(fields.transactionId, "tx");
  assert.equal(fields.orderId, "ord");
  assert.equal(fields.checkoutId, "co");
});

test("hosted checkout URL is read from Hubtel's response wrapper", () => {
  assert.equal(
    checkoutUrlFromResponse({ responseCode: "0000", data: { checkoutUrl: "https://checkout.hubtel.com/pay/abc" } }),
    "https://checkout.hubtel.com/pay/abc",
  );
  assert.equal(checkoutUrlFromResponse({ Data: { CheckoutUrl: "http://not-https.example" } }), "");
  assert.equal(checkoutUrlFromResponse({}), "");
  assert.equal(checkoutIdFromResponse({ data: { checkoutId: "co-1" } }), "co-1");
});

test("checkout descriptions are plain ASCII", () => {
  assert.equal(checkoutDescription("Swedish Massage"), "Elara Spa - Swedish Massage");
  assert.equal(checkoutDescription("Glow 🌸 Together"), "Elara Spa - Glow Together");
  assert.ok(checkoutDescription("A".repeat(200)).length <= 90);
});

test("only untouched or failed attempts may start another checkout", () => {
  assert.equal(canRetryPayment("none"), true);
  assert.equal(canRetryPayment("failed"), true);
  for (const status of ["pending", "paid", "expired", "refunded", "anomaly"]) {
    assert.equal(canRetryPayment(status), false, `${status} must not start a new checkout`);
  }
});

test("a thrown action becomes a stable payment failure code", () => {
  assert.equal(paymentFailureCode(new Error("PAYMENT_START_FAILED")), "PAYMENT_START_FAILED");
  assert.equal(paymentFailureCode(new Error("HUBTEL_NOT_CONFIGURED")), "HUBTEL_NOT_CONFIGURED");
  assert.equal(paymentFailureCode("fetch failed"), "fetch failed");
  assert.equal(paymentFailureCode(new Error("  ")), "PAYMENT_START_FAILED");
  assert.equal(paymentFailureCode(undefined), "PAYMENT_START_FAILED");
  assert.equal(paymentFailureCode({ code: "500" }), "PAYMENT_START_FAILED");
});

test("guest copy distinguishes pay-at-spa from every payment state", () => {
  for (const status of PAYMENT_STATUSES) {
    const message = paymentStateMessage(status, true);
    assert.ok(message.length > 10, `missing copy for ${status}`);
  }
  assert.equal(
    paymentStateMessage("none", false),
    "Payment is taken at the spa after your treatment.",
  );
  assert.match(paymentStateMessage("none", true), /hasn't been started/i);
  assert.match(paymentStateMessage("none", true), /pay now/i);
  assert.match(paymentStateMessage("failed", true), /try again/i);
  assert.match(paymentStateMessage("expired", true), /book again/i);
  assert.match(paymentStateMessage("anomaly", true), /don't pay again/i);
});

test("configuration reads the owner's variable names and builds Hubtel URLs", () => {
  assert.throws(
    () => paymentConfig({}),
    /HUBTEL_NOT_CONFIGURED/,
  );
  const config = paymentConfig({
    HUBTEL_API_ID: "id",
    HUBTEL_API_KEY: "key",
    HUBTEL_MERCHANT_ACCOUNT_NUMBER: "11684",
    NEXT_PUBLIC_SITE_URL: "https://www.myelaraspa.com/",
  });
  const urls = paymentEndpoints(config);
  assert.equal(urls.checkout, "https://payproxyapi.hubtel.com/items/initiate");
  assert.equal(urls.status, "https://api-txnstatus.hubtel.com/transactions/11684/status");
  assert.equal(urls.refund("ord"), "https://refund-api.hubtel.com/refund/11684/order/ord");
  assert.equal(urls.callback, "https://www.myelaraspa.com/api/payments/hubtel/callback");
  assert.equal(urls.returnUrl("EL-1"), "https://www.myelaraspa.com/book/EL-1?payment=returned");
});

test("status-first pending recovery settles paid, retries unpaid/404, resumes live URL, and refuses when unreachable", () => {
  assert.deepEqual(
    decidePendingRecovery({ result: "paid", notFound: false, reachable: true, checkoutUrl: null }),
    { action: "settle_paid" },
  );
  assert.deepEqual(
    decidePendingRecovery({ result: "failed", notFound: false, reachable: true, checkoutUrl: "https://pay.hubtel.com/1" }),
    { action: "retry_new" },
  );
  assert.deepEqual(
    decidePendingRecovery({ result: "unknown", notFound: true, reachable: true, checkoutUrl: null }),
    { action: "retry_new" },
  );
  assert.deepEqual(
    decidePendingRecovery({ result: "unknown", notFound: false, reachable: true, checkoutUrl: "https://pay.hubtel.com/1" }),
    { action: "resume_url", checkoutUrl: "https://pay.hubtel.com/1" },
  );
  assert.deepEqual(
    decidePendingRecovery({ result: "unknown", notFound: false, reachable: false, checkoutUrl: "https://pay.hubtel.com/1" }),
    { action: "refuse" },
  );
  assert.deepEqual(
    decidePendingRecovery({ result: "unknown", notFound: false, reachable: true, checkoutUrl: null }),
    { action: "refuse" },
  );
});
