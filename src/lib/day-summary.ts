import type { BookingStatus } from "./types.ts";

type Row = { status: BookingStatus; price: number | string };

/**
 * The Schedule page's figures for one day. A no-show is neither a visit nor money coming in,
 * though it still holds its bed (the open-slot count works that out separately).
 */
export function daySummary(bookings: readonly Row[]) {
  const count = (status: BookingStatus) => bookings.filter((b) => b.status === status).length;
  const visiting = bookings.filter((b) => b.status !== "cancelled" && b.status !== "no_show");
  return {
    visits: visiting.length,
    revenue: visiting.reduce((sum, b) => sum + (Number(b.price) || 0), 0),
    completed: count("completed"),
    inSpa: count("arrived"),
    noShows: count("no_show"),
  };
}

/** The line under Booked Visits, worded for the day being viewed. */
export function openSlotsNote(open: number, date: string, today: string): string {
  if (date < today) return "This day has passed";
  const slots = `${open} open slot${open === 1 ? "" : "s"}`;
  return date === today ? `${slots} left today` : slots;
}
