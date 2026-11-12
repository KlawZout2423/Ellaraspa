import type { Booking } from "./types";

type CustomerBooking = Pick<
  Booking,
  "id" | "reference" | "service_name" | "customer_name" | "customer_phone" | "customer_email" | "start_at" | "status"
>;

export type Customer = {
  key: string;
  name: string;
  phone: string;
  email: string | null;
  completed: number;
  noShows: number;
  cancelled: number;
  upcoming: number;
  returning: boolean;
  missedBefore: boolean;
  history: CustomerBooking[];
};

/** Digits of a phone number in local form, so 024..., +233 24... and 23324... all match. */
export function phoneKey(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.startsWith("233") ? `0${digits.slice(3)}` : digits;
}

const newestFirst = (a: CustomerBooking, b: CustomerBooking) => Date.parse(b.start_at) - Date.parse(a.start_at);

/** Guests aren't stored separately, so each person is worked out from their bookings by phone number. */
export function groupCustomers(bookings: CustomerBooking[], now: number): Customer[] {
  const byPhone = new Map<string, CustomerBooking[]>();
  for (const booking of bookings) {
    const key = phoneKey(booking.customer_phone);
    byPhone.set(key, [...(byPhone.get(key) ?? []), booking]);
  }

  return [...byPhone.entries()]
    .map(([key, rows]) => {
      const history = [...rows].sort(newestFirst);
      const count = (status: Booking["status"]) => history.filter((b) => b.status === status).length;
      const completed = count("completed");
      const noShows = count("no_show");
      return {
        key,
        name: history[0].customer_name,
        phone: history[0].customer_phone,
        email: history.find((b) => b.customer_email)?.customer_email ?? null,
        completed,
        noShows,
        cancelled: count("cancelled"),
        upcoming: history.filter(
          (b) => (b.status === "confirmed" || b.status === "arrived") && Date.parse(b.start_at) > now,
        ).length,
        returning: completed >= 2,
        missedBefore: noShows > 0,
        history,
      };
    })
    .sort((a, b) => newestFirst(a.history[0], b.history[0]));
}

export function searchCustomers(customers: Customer[], query: string): Customer[] {
  const name = query.trim().toLowerCase();
  if (!name) return customers;
  const digits = phoneKey(query);
  return customers.filter((c) => c.name.toLowerCase().includes(name) || (digits && c.key.includes(digits)));
}

/**
 * PostgREST filters for the Bookings search. Phone numbers are matched on their digits
 * (bookings.phone_digits), without the leading 0 or 233, so any way of typing one works.
 */
export function bookingSearchFilters(query: string): string[] {
  const q = query.trim();
  const filters = [`customer_name.ilike.*${q}*`, `reference.ilike.*${q}*`];
  const digits = phoneKey(q).replace(/^0/, "");
  if (digits.length >= 4) filters.push(`phone_digits.like.*${digits}*`);
  return filters;
}
