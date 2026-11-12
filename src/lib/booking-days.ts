import { addDays, formatDate } from "./time.ts";
import type { Slot } from "./types.ts";

export type DayOption = { date: string; weekday: string; day: string; month: string };

/** The days after today a guest can pick under "Other days", never past max_days_ahead. */
export function dayOptions(today: string, maxDaysAhead: number, timeZone: string, count = 14): DayOption[] {
  const total = Math.max(0, Math.min(count, maxDaysAhead));
  return Array.from({ length: total }, (_, i) => {
    const date = addDays(today, i + 1);
    const [weekday, day, month] = formatDate(date, timeZone, "short").replace(",", "").split(" ");
    return { date, weekday: i === 0 ? "Tomorrow" : weekday, day, month };
  });
}

/** True when at least one time can still be booked. */
export function hasFreeTimes(slots: readonly Slot[] | null): boolean {
  return !!slots?.some((s) => s.remaining > 0);
}

/** Times only count for the day they were loaded for, so a day change never shows the old day's times. */
export function slotsForDate(loaded: { date: string; slots: Slot[] } | null, date: string): Slot[] | null {
  return loaded && loaded.date === date ? loaded.slots : null;
}

const HOUR_MS = 3_600_000;

/** Guests book an hour before it starts; staff can still fit a walk-in in until it ends. Same rule as the database. */
export function stillBookable(start: string, now: number, forStaff: boolean): boolean {
  const startMs = Date.parse(start);
  return (forStaff ? startMs + HOUR_MS : startMs) > now;
}
