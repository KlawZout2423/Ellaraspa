import type { Booking } from "./types";

type Row = Pick<Booking, "start_at" | "status" | "source" | "acknowledged_at" | "reminded_at">;

// The strict `null` checks keep these lists empty until migration 0007 has added the columns.

/** Online bookings nobody at the spa has looked at yet. */
export function needsConfirmation<T extends Row>(bookings: T[], now: number): T[] {
  return bookings.filter(
    (b) =>
      b.source === "online" && b.status === "confirmed" && b.acknowledged_at === null && Date.parse(b.start_at) > now,
  );
}

/** Appointments within [from, to) whose guest hasn't been reminded. */
export function needsReminder<T extends Row>(bookings: T[], [from, to]: [string, string]): T[] {
  const start = Date.parse(from);
  const end = Date.parse(to);
  return bookings.filter((b) => {
    const at = Date.parse(b.start_at);
    return b.status === "confirmed" && b.reminded_at === null && at >= start && at < end;
  });
}
