import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const REQUIRED_ROUTES = [
  // Public site
  "src/app/(site)/page.tsx",
  "src/app/(site)/about/page.tsx",
  "src/app/(site)/location/page.tsx",
  "src/app/(site)/contact/page.tsx",
  "src/app/(site)/book/page.tsx",
  "src/app/(site)/book/[reference]/page.tsx",
  "src/app/(site)/my-booking/page.tsx",
  "src/app/(site)/terms/page.tsx",

  // Staff authentication
  "src/app/login/page.tsx",

  // Staff / Owner dashboard
  "src/app/dashboard/page.tsx",
  "src/app/dashboard/layout.tsx",
  "src/app/dashboard/bookings/page.tsx",
  "src/app/dashboard/bookings/[id]/page.tsx",
  "src/app/dashboard/bookings/new/page.tsx",
  "src/app/dashboard/feedback/page.tsx",
  "src/app/dashboard/reports/page.tsx",
  "src/app/dashboard/services/page.tsx",
  "src/app/dashboard/packages/page.tsx",
  "src/app/dashboard/settings/page.tsx",
  "src/app/dashboard/staff/page.tsx",
];

test("Route Files Verification - All Required Page Endpoints Exist", () => {
  for (const route of REQUIRED_ROUTES) {
    const fullPath = path.resolve(process.cwd(), route);
    assert.ok(fs.existsSync(fullPath), `Route file missing: ${route}`);
  }
});

test("Guest Journey Flow Integrity - Links and Parameters", () => {
  // 1. Home page must link to treatments anchor and booking
  const homeContent = fs.readFileSync(path.resolve(process.cwd(), "src/app/(site)/page.tsx"), "utf8");
  assert.ok(homeContent.includes('href="/book"'), "Home page must have /book CTA");
  // Treatments open a pop-up whose "Book this treatment" carries the service.
  const sheet = fs.readFileSync(path.resolve(process.cwd(), "src/components/detail-sheet.tsx"), "utf8");
  assert.ok(sheet.includes('href={`/book?service=${item.id}`}'), "Book this treatment must link with service query param");
  assert.ok(homeContent.includes('id="treatments"'), "Treatments section must have id anchor");

  // 2. Navigation must include all main pages
  const navContent = fs.readFileSync(path.resolve(process.cwd(), "src/components/site-nav.tsx"), "utf8");
  assert.ok(navContent.includes('href: "/#treatments"'));
  assert.ok(navContent.includes('href: "/about"'));
  assert.ok(navContent.includes('href: "/location"'));
  assert.ok(navContent.includes('href: "/my-booking"'));

  // 3. Lookup action redirects to booking reference
  const lookupAction = fs.readFileSync(path.resolve(process.cwd(), "src/app/(site)/my-booking/actions.ts"), "utf8");
  assert.ok(lookupAction.includes("redirect(`/book/${data}`)"), "Lookup must redirect to /book/[reference]");
});

test("Staff & Admin Navigation Flow Integrity", () => {
  const dashNav = fs.readFileSync(path.resolve(process.cwd(), "src/app/dashboard/nav.tsx"), "utf8");

  // Daily operations
  assert.ok(dashNav.includes('href: "/dashboard"'));
  assert.ok(dashNav.includes('href: "/dashboard/bookings"'));
  assert.ok(dashNav.includes('href: "/dashboard/bookings/new"'));

  // Feedback
  assert.ok(dashNav.includes('href: "/dashboard/feedback"'));

  // Owner sections
  assert.ok(dashNav.includes('href: "/dashboard/reports"'));
  assert.ok(dashNav.includes('href: "/dashboard/services"'));
  assert.ok(dashNav.includes('href: "/dashboard/staff"'));
  assert.ok(dashNav.includes('href: "/dashboard/settings"'));
});

test("Proxy Middleware Route Protection", () => {
  const proxyContent = fs.readFileSync(path.resolve(process.cwd(), "src/proxy.ts"), "utf8");
  assert.ok(proxyContent.includes('pathname.startsWith("/dashboard")'), "Proxy must guard /dashboard");
  assert.ok(proxyContent.includes('new URL("/login", request.url)'), "Proxy must redirect unauthenticated visitors to /login");
  assert.ok(proxyContent.includes('matcher: ["/dashboard/:path*", "/login"]'), "Proxy must match dashboard and login");
});


test("Server action - public bookings validate the terms tick and record the version", () => {
  const actions = fs.readFileSync(path.resolve(process.cwd(), "src/lib/booking-actions.ts"), "utf8");
  assert.ok(actions.includes("publicBookingSchema"), "Public bookings must use the schema with acceptedTerms");
  assert.ok(actions.includes("p_terms_version"), "The terms version must be passed to create_booking");
  assert.ok(actions.includes("TERMS_VERSION"), "The current terms version must come from src/lib/terms.ts");
  assert.ok(!actions.includes("z.object("), "The booking schema lives in src/lib/booking-rules.ts");
});

test("Terms page is linked from the footer and listed in the sitemap", () => {
  const layout = fs.readFileSync(path.resolve(process.cwd(), "src/app/(site)/layout.tsx"), "utf8");
  const sitemap = fs.readFileSync(path.resolve(process.cwd(), "src/app/sitemap.ts"), "utf8");
  assert.ok(layout.includes('href="/terms"'), "Footer must link to /terms");
  assert.ok(sitemap.includes('"/terms"'), "Sitemap must list /terms");
});

test("Confirmation page follows the rebook policy and the dashboard shows the agreement", () => {
  const confirm = fs.readFileSync(path.resolve(process.cwd(), "src/app/(site)/book/[reference]/page.tsx"), "utf8");
  const detail = fs.readFileSync(path.resolve(process.cwd(), "src/app/dashboard/bookings/[id]/page.tsx"), "utf8");
  assert.ok(confirm.includes("Need to rebook?"));
  assert.ok(confirm.includes("Booked sessions can be rebooked but are not refundable."));
  assert.ok(detail.includes("Agreed to terms"));
});

test("Booking wizard sends guests to Hubtel hosted checkout", () => {
  const wizard = fs.readFileSync(path.resolve(process.cwd(), "src/components/booking/booking-wizard.tsx"), "utf8");
  assert.ok(wizard.includes("Confirm & pay"), "Final button must promise payment");
  assert.ok(wizard.includes("startBookingPayment("), "Booking must start payment before redirecting");
  assert.ok(wizard.includes("window.location.assign(checkoutUrl)"), "Guest must land on Hubtel's hosted checkout");
  assert.ok(wizard.includes("Pay now"), "A failed checkout must offer a retry that keeps the reference");
});

test("Hubtel callback verifies with Hubtel before marking a booking paid", () => {
  const callback = fs.readFileSync(
    path.resolve(process.cwd(), "src/app/api/payments/hubtel/callback/route.ts"),
    "utf8",
  );
  assert.ok(callback.includes("fetchHubtelStatus("), "Callback must ask Hubtel for the real status");
  assert.ok(callback.includes("decideCallbackSettlement("), "Callback must let Status Check decide, with Hubtel's charges allowed");
  assert.ok(callback.includes("redactPayment("), "Callback payloads must be logged without personal details");
  assert.ok(callback.includes("settle_booking_payment"), "Callback must settle through the guarded RPC");
  assert.ok(callback.includes("sendBookingConfirmation("), "Paid bookings must email the guest");
  assert.ok(callback.includes("revalidatePath("), "Cached pages must be refreshed");
  assert.ok(callback.includes("108.129.40.25"), "Only Hubtel's documented IP may settle without Status Check");
});

test("Opening the callback URL in a browser shows a status page without any payment data", () => {
  const callback = fs.readFileSync(
    path.resolve(process.cwd(), "src/app/api/payments/hubtel/callback/route.ts"),
    "utf8",
  );
  const getHandler = callback.slice(callback.indexOf("export function GET"), callback.indexOf("export async function POST"));

  assert.ok(getHandler.length > 0, "The callback must answer browser visits with GET");
  assert.ok(getHandler.includes("text/html"), "Browser visits get a page, not a 405");
  assert.ok(!/createAdminClient|from\(|fetchHubtelStatus|request/.test(getHandler), "The page must not read bookings or Hubtel");
});

test("Status Check and refunds leave through Fixie's whitelisted static IPs", () => {
  const gateway = fs.readFileSync(path.resolve(process.cwd(), "src/lib/payment-gateway.ts"), "utf8");
  const proxy = fs.readFileSync(path.resolve(process.cwd(), "src/lib/hubtel-fetch.ts"), "utf8");
  const statusCall = gateway.slice(gateway.indexOf("export async function fetchHubtelStatus"));
  const refundCall = gateway.slice(gateway.indexOf("export async function requestHubtelRefund"));

  assert.match(statusCall, /^[\s\S]*?await hubtelFetch\(url,/, "Status Check must use the proxied fetch");
  assert.match(refundCall, /^[\s\S]*?await hubtelFetch\(endpoints\.refund\(/, "Refunds must use the proxied fetch");
  assert.ok(proxy.includes('import "server-only"'), "The proxy URL holds a secret and must stay on the server");
  assert.ok(proxy.includes("ProxyAgent"), "Calls must be tunnelled through the proxy");
  assert.ok(proxy.includes("hubtelProxyUrl("), "The proxy URL must be validated before use");
});

test("Stale payments are swept on demand with a daily fallback only", () => {
  const actions = fs.readFileSync(path.resolve(process.cwd(), "src/lib/booking-actions.ts"), "utf8");
  const bookingPage = fs.readFileSync(path.resolve(process.cwd(), "src/app/(site)/book/[reference]/page.tsx"), "utf8");
  const recheck = fs.readFileSync(path.resolve(process.cwd(), "src/app/api/payments/recheck/route.ts"), "utf8");
  const vercel = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), "vercel.json"), "utf8"));

  assert.ok(actions.includes("expireStalePayments()"), "Availability must release abandoned slots");
  assert.ok(bookingPage.includes("expireStalePayments()"), "Booking read must release abandoned slots");
  assert.ok(recheck.includes("CRON_SECRET"), "Fallback sweep must be guarded");
  assert.ok(recheck.includes("getPaymentStatus("), "Fallback sweep must recheck pending payments");
  assert.ok(recheck.includes("STATUS_CHECK_AFTER_MINUTES"), "Fallback sweep uses the five-minute threshold");
  assert.equal(vercel.crons.length, 1, "Only the daily fallback should be scheduled");
  assert.match(vercel.crons[0].schedule, /^0 \d+ \* \* \*$/, "Cron must run once a day");
});

test("Guest booking page explains every payment state", () => {
  const page = fs.readFileSync(path.resolve(process.cwd(), "src/app/(site)/book/[reference]/page.tsx"), "utf8");
  const control = fs.readFileSync(
    path.resolve(process.cwd(), "src/app/(site)/book/[reference]/payment-control.tsx"),
    "utf8",
  );

  assert.ok(page.includes("payment_required"), "Page must read the payment requirement");
  assert.ok(page.includes("payment_status"), "Page must read the payment state");
  assert.ok(page.includes("paid at booking"), "Paid bookings must say the price was paid");
  assert.ok(page.includes("<PaymentControl"), "Actionable states need payment buttons");
  assert.ok(control.includes("Check payment status"), "Pending payments can be rechecked");
  assert.ok(control.includes("Pay now"), "Retrying must keep the same booking");
  assert.ok(control.includes("getPaymentStatus("), "Check button must ask the server");
  assert.ok(control.includes("startBookingPayment("), "Pay button must start hosted checkout");
});

test("Dashboard shows payment state and owner-only refund and cancel", () => {
  const list = fs.readFileSync(path.resolve(process.cwd(), "src/app/dashboard/bookings/page.tsx"), "utf8");
  const detail = fs.readFileSync(path.resolve(process.cwd(), "src/app/dashboard/bookings/[id]/page.tsx"), "utf8");
  const controls = fs.readFileSync(
    path.resolve(process.cwd(), "src/app/dashboard/bookings/[id]/booking-controls.tsx"),
    "utf8",
  );
  const actions = fs.readFileSync(path.resolve(process.cwd(), "src/app/dashboard/actions.ts"), "utf8");

  assert.ok(list.includes("<PaymentBadge"), "Booking list must show payment badges");
  assert.ok(detail.includes("<PaymentBadge"), "Booking detail must show payment badges");
  assert.ok(detail.includes("Needs review"), "Anomaly bookings must be flagged");
  assert.ok(detail.includes("payment_transaction_id"), "Owner must see the transaction id for review");
  assert.ok(controls.includes("Refund &amp; cancel"), "Owner gets an explicit refund action");
  assert.match(controls, /Refund this payment and cancel the booking\?/, "Refund needs a clear confirmation");
  assert.ok(actions.includes("refundAndCancelBooking("), "Refund must run through a server action");
  assert.ok(actions.includes("requestHubtelRefund("), "Server action must call Hubtel refund");
  assert.ok(actions.includes("payment_status: \"refunded\""), "Refund must be recorded");
  assert.ok(actions.includes("sendRefundNotice("), "Guest must be emailed after a refund");
});

test("Terms, messages and setup docs describe paid-at-booking", () => {
  const terms = fs.readFileSync(path.resolve(process.cwd(), "src/lib/terms.ts"), "utf8");
  const email = fs.readFileSync(path.resolve(process.cwd(), "src/lib/email.ts"), "utf8");
  const messages = fs.readFileSync(path.resolve(process.cwd(), "src/lib/messages.ts"), "utf8");
  const env = fs.readFileSync(path.resolve(process.cwd(), ".env.example"), "utf8");
  const readme = fs.readFileSync(path.resolve(process.cwd(), "README.md"), "utf8");

  assert.ok(terms.includes('TERMS_VERSION = "2026-11-29"'), "Terms version must be bumped");
  assert.match(terms, /full price is paid when you book/i, "House rules must mention payment at booking");
  assert.match(terms, /Hubtel/, "Terms must name the payment provider");
  assert.match(terms, /only if Elara cancels/i, "Refund policy must be explicit");
  assert.match(email, /payment received/i, "Confirmation email must say money arrived");
  assert.match(messages, /payment received/i, "WhatsApp copy must say money arrived");
  assert.match(env, /^HUBTEL_API_ID=$/m, "API id placeholder must be documented");
  assert.match(env, /^HUBTEL_API_KEY=$/m, "API key placeholder must be documented");
  assert.match(env, /^HUBTEL_MERCHANT_ACCOUNT_NUMBER=$/m, "Merchant placeholder must be documented");
  assert.match(env, /^CRON_SECRET=$/m, "Cron secret placeholder must be documented");
  assert.match(readme, /0014_hubtel_payments\.sql/, "README must list the payment migration");
  assert.match(readme, /server.only/i, "README must warn credentials are server-only");
});

test("Package saving uploads on save and ignores cleared file inputs", () => {
  const actions = fs.readFileSync(path.resolve(process.cwd(), "src/app/dashboard/actions.ts"), "utf8");

  assert.match(actions, /async function uploadSpaPhotoFile\(/, "Upload helper must be shared");
  assert.match(actions, /async function removeSpaPhoto\(/, "Cleanup helper must be shared");
  assert.match(
    actions,
    /export async function saveService[\s\S]*?isChosenPhotoFile\(file\)/,
    "Service save must ignore a cleared input",
  );
  assert.match(
    actions,
    /export async function savePackage[\s\S]*?const fields = \[\.\.\.formData\.entries\(\)\]/,
    "Package fields must exclude the file entry",
  );
  assert.match(
    actions,
    /export async function savePackage[\s\S]*?isChosenPhotoFile\(file\)/,
    "Package save must ignore a cleared input",
  );
  assert.match(
    actions,
    /export async function savePackage[\s\S]*?uploadSpaPhotoFile\(file,/,
    "Package save must upload on save",
  );
  assert.match(
    actions,
    /export async function savePackage[\s\S]*?removeSpaPhoto\(previousImage\)/,
    "Package save must delete the superseded blob",
  );
});

test("Package form offers the gallery picker and phone upload", () => {
  const form = fs.readFileSync(
    path.resolve(process.cwd(), "src/app/dashboard/packages/package-form.tsx"),
    "utf8",
  );

  assert.ok(form.includes("Use suggested photo"), "Packages need a no-photo choice");
  assert.ok(form.includes("Upload from phone"), "Packages need a phone upload control");
  assert.ok(form.includes("Clear new photo"), "A staged upload can be discarded");
  assert.ok(form.includes("previewUrl"), "The new photo needs a live preview");
  assert.ok(form.includes("MAX_PHOTO_BYTES"), "The form checks the 5 MB limit");
  assert.ok(form.includes("PHOTO_TYPES"), "The form checks JPG, PNG and WebP");
  assert.ok(form.includes("isUploadedPhoto"), "Uploaded photos stay selectable after save");
  assert.ok(
    form.includes('from "@/lib/service-images"'),
    "Uploaded-photo validation must be imported from its own module",
  );
  assert.match(form, /<Image[\s\S]*?src=\{preview\}/, "The preview renders the selected photo");
});
