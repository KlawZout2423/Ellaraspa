import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { needsConfirmation, needsReminder } from "../src/lib/attention.ts";
import { socialLinks } from "../src/lib/contact.ts";
import { groupCustomers, phoneKey, searchCustomers } from "../src/lib/customers.ts";
import { bedLabel } from "../src/lib/format.ts";
import { confirmationMessage, reminderMessage, spaNoticeMessage } from "../src/lib/messages.ts";
import { siteUrl } from "../src/lib/site.ts";

const NOW = Date.parse("2026-11-02T10:00:00Z");

function booking(overrides = {}) {
  return {
    id: "b1",
    reference: "EL-AAAA2222",
    service_name: "Massage Therapy",
    customer_name: "Ama Mensah",
    customer_phone: "0241112222",
    customer_email: null,
    start_at: "2026-11-03T10:00:00Z",
    status: "confirmed",
    source: "online",
    acknowledged_at: null,
    reminded_at: null,
    ...overrides,
  };
}

test("Phone key - local and international forms of a number match", () => {
  assert.strictEqual(phoneKey("024 111 2222"), "0241112222");
  assert.strictEqual(phoneKey("+233 24 111 2222"), "0241112222");
  assert.strictEqual(phoneKey("233241112222"), "0241112222");
});

test("Customers - bookings under both forms of a number are one person", () => {
  const customers = groupCustomers(
    [
      booking({ id: "a", customer_phone: "0241112222" }),
      booking({ id: "b", customer_phone: "+233 24 111 2222" }),
      booking({ id: "c", customer_phone: "0559998888", customer_name: "Kofi Owusu" }),
    ],
    NOW,
  );
  assert.strictEqual(customers.length, 2);
  assert.deepStrictEqual(
    customers.find((c) => c.key === "0241112222").history.map((b) => b.id).sort(),
    ["a", "b"],
  );
});

test("Customers - the most recent booking supplies the name and contact details", () => {
  const [customer] = groupCustomers(
    [
      booking({ id: "old", customer_name: "A. Mensah", start_at: "2026-01-01T10:00:00Z" }),
      booking({
        id: "new",
        customer_name: "Ama Mensah",
        customer_email: "ama@example.com",
        start_at: "2026-10-01T10:00:00Z",
      }),
    ],
    NOW,
  );
  assert.strictEqual(customer.name, "Ama Mensah");
  assert.strictEqual(customer.email, "ama@example.com");
  assert.deepStrictEqual(customer.history.map((b) => b.id), ["new", "old"]);
});

test("Customers - visits are counted by what actually happened", () => {
  const [customer] = groupCustomers(
    [
      booking({ id: "1", status: "completed", start_at: "2026-01-01T10:00:00Z" }),
      booking({ id: "2", status: "completed", start_at: "2026-02-01T10:00:00Z" }),
      booking({ id: "3", status: "no_show", start_at: "2026-03-01T10:00:00Z" }),
      booking({ id: "4", status: "cancelled", start_at: "2026-04-01T10:00:00Z" }),
      booking({ id: "5", status: "confirmed", start_at: "2026-11-05T10:00:00Z" }),
      booking({ id: "6", status: "confirmed", start_at: "2026-10-01T10:00:00Z" }),
    ],
    NOW,
  );
  assert.strictEqual(customer.completed, 2);
  assert.strictEqual(customer.noShows, 1);
  assert.strictEqual(customer.cancelled, 1);
  // Confirmed but already past is not upcoming.
  assert.strictEqual(customer.upcoming, 1);
  assert.strictEqual(customer.returning, true);
  assert.strictEqual(customer.missedBefore, true);
});

test("Customers - one visit is not yet a returning guest", () => {
  const [customer] = groupCustomers([booking({ status: "completed" })], NOW);
  assert.strictEqual(customer.returning, false);
  assert.strictEqual(customer.missedBefore, false);
});

test("Customers - the person seen most recently comes first", () => {
  const customers = groupCustomers(
    [
      booking({ customer_phone: "0200000001", start_at: "2026-01-01T10:00:00Z" }),
      booking({ customer_phone: "0200000002", start_at: "2026-09-01T10:00:00Z" }),
    ],
    NOW,
  );
  assert.deepStrictEqual(customers.map((c) => c.key), ["0200000002", "0200000001"]);
});

test("Customer search - finds by name or by a number in any format", () => {
  const customers = groupCustomers(
    [
      booking({ customer_phone: "0241112222", customer_name: "Ama Mensah" }),
      booking({ customer_phone: "0559998888", customer_name: "Kofi Owusu" }),
    ],
    NOW,
  );
  const names = (q) => searchCustomers(customers, q).map((c) => c.name);
  assert.deepStrictEqual(names("ama"), ["Ama Mensah"]);
  assert.deepStrictEqual(names("0559"), ["Kofi Owusu"]);
  assert.deepStrictEqual(names("+233 24"), ["Ama Mensah"]);
  assert.deepStrictEqual(names("nobody"), []);
  assert.strictEqual(names("").length, 2);
});

test("New online bookings - only unseen online bookings still to come", () => {
  const due = needsConfirmation(
    [
      booking({ id: "new" }),
      booking({ id: "seen", acknowledged_at: "2026-11-01T10:00:00Z" }),
      booking({ id: "staff", source: "staff" }),
      booking({ id: "cancelled", status: "cancelled" }),
      booking({ id: "past", start_at: "2026-11-01T10:00:00Z" }),
    ],
    NOW,
  );
  assert.deepStrictEqual(due.map((b) => b.id), ["new"]);
});

test("Reminders - confirmed bookings inside the range that have not had one", () => {
  const due = needsReminder(
    [
      booking({ id: "due", source: "staff" }),
      booking({ id: "reminded", reminded_at: "2026-11-02T09:00:00Z" }),
      booking({ id: "arrived", status: "arrived" }),
      booking({ id: "before", start_at: "2026-11-02T23:59:00Z" }),
      booking({ id: "first-moment", start_at: "2026-11-03T00:00:00Z" }),
      booking({ id: "after", start_at: "2026-11-04T00:00:00Z" }),
    ],
    ["2026-11-03T00:00:00.000Z", "2026-11-04T00:00:00.000Z"],
  );
  assert.deepStrictEqual(due.map((b) => b.id), ["due", "first-moment"]);
});

const DETAILS = {
  spaName: "Elara Spa & Wellness Center",
  customerName: "Ama Serwaa Mensah",
  serviceName: "Nail Care",
  when: "Tuesday 3 November 2026 at 2:00 pm",
  reference: "EL-AAAA2222",
  address: "Mirage, Ho",
};

test("Messages - guests are greeted by first name and told what, when and where", () => {
  for (const message of [confirmationMessage(DETAILS), reminderMessage(DETAILS)]) {
    assert.match(message, /\bAma\b/);
    assert.doesNotMatch(message, /Mensah/);
    for (const part of ["Nail Care", DETAILS.when, "EL-AAAA2222", "Mirage, Ho"]) {
      assert.ok(message.includes(part), `missing ${part}`);
    }
  }
});

test("Messages - a confirmation and a reminder read differently", () => {
  assert.notStrictEqual(confirmationMessage(DETAILS), reminderMessage(DETAILS));
});

test("Messages - a reminder sent days ahead doesn't claim the visit is tomorrow", () => {
  assert.doesNotMatch(reminderMessage(DETAILS), /tomorrow/i);
});

test("Messages - a missing address leaves no gap or stray text", () => {
  const message = reminderMessage({ ...DETAILS, address: "" });
  assert.doesNotMatch(message, /undefined|\bat \.|: *\n|\n\n\n/);
});

test("Messages - the note to the spa carries the guest's full name and reference", () => {
  const message = spaNoticeMessage(DETAILS);
  assert.ok(message.includes("Ama Serwaa Mensah"));
  assert.ok(message.includes("EL-AAAA2222"));
  assert.ok(message.includes(DETAILS.when));
});

test("Site address - an explicit address wins and loses its trailing slash", () => {
  assert.strictEqual(
    siteUrl({ NEXT_PUBLIC_SITE_URL: "https://elaraspa.com/", VERCEL_PROJECT_PRODUCTION_URL: "x.vercel.app" }),
    "https://elaraspa.com",
  );
});

test("Site address - falls back to the Vercel address, then to this computer", () => {
  assert.strictEqual(siteUrl({ VERCEL_PROJECT_PRODUCTION_URL: "elara.vercel.app" }), "https://elara.vercel.app");
  assert.strictEqual(siteUrl({}), "http://localhost:3000");
});

test("Social links - only the ones the owner has added are shown", () => {
  assert.deepStrictEqual(socialLinks({ instagram: "", tiktok: "" }), []);
  assert.deepStrictEqual(socialLinks({ instagram: "https://instagram.com/x", tiktok: "" }), [
    { label: "Instagram", href: "https://instagram.com/x" },
  ]);
  assert.strictEqual(socialLinks({ instagram: "https://i.example", tiktok: "https://t.example" }).length, 2);
});

test("Bed label - tells staff which bed, unless there is only one", () => {
  assert.strictEqual(bedLabel(2, 2), "Bed 2");
  assert.strictEqual(bedLabel(1, 1), "Private room");
});

test("Launch pages - privacy, customers and search-engine files exist", () => {
  for (const file of [
    "src/app/(site)/privacy/page.tsx",
    "src/app/dashboard/customers/page.tsx",
    "src/app/robots.ts",
    "src/app/sitemap.ts",
    "src/app/opengraph-image.jpg",
  ]) {
    assert.ok(fs.existsSync(path.resolve(process.cwd(), file)), `Missing ${file}`);
  }
});

test("Booking search - a phone number is found however it was typed", async () => {
  const { bookingSearchFilters } = await import("../src/lib/customers.ts");
  for (const typed of ["0248502367", "024 850 2367", "+233 24 850 2367", "233248502367"]) {
    assert.ok(bookingSearchFilters(typed).includes("phone_digits.like.*248502367*"), typed);
  }
  assert.ok(bookingSearchFilters("850 2367").includes("phone_digits.like.*8502367*"));
});

test("Booking search - names and references don't search phone numbers", async () => {
  const { bookingSearchFilters } = await import("../src/lib/customers.ts");
  assert.deepStrictEqual(bookingSearchFilters("Ama"), ["customer_name.ilike.*Ama*", "reference.ilike.*Ama*"]);
  assert.ok(!bookingSearchFilters("EL-7KQ").some((f) => f.startsWith("phone_digits")));
});

test("Messages - the confirmation and reminder link to the guest's booking", async () => {
  const { bookingLink } = await import("../src/lib/messages.ts");
  const link = bookingLink("https://elara.test", "EL-AAAA2222");
  assert.strictEqual(link, "https://elara.test/book/EL-AAAA2222");
  for (const message of [confirmationMessage({ ...DETAILS, link }), reminderMessage({ ...DETAILS, link })]) {
    assert.ok(message.includes(link), message);
  }
});

test("Messages - without a link there's no empty link line", () => {
  assert.doesNotMatch(confirmationMessage({ ...DETAILS, link: "" }), /https?:|booking:\s*$/m);
});

test("Messages - after a visit the guest is asked for feedback, with the link", async () => {
  const { feedbackMessage } = await import("../src/lib/messages.ts");
  const message = feedbackMessage({ ...DETAILS, link: "https://elara.test/book/EL-AAAA2222" });
  assert.match(message, /\bAma\b/);
  assert.match(message, /feedback|how .* went/i);
  assert.ok(message.includes("Nail Care"));
  assert.ok(message.includes("https://elara.test/book/EL-AAAA2222"));
});
