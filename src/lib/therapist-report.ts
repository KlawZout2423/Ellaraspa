// Monthly counts per therapist, for the owner's bonus targets.
// A month is "YYYY-MM" in the spa's timezone.

import { dayRange, localDateOf, todayIn } from "./time.ts";
import type { BonusTargets, BookingStatus, Therapist } from "./types.ts";

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function isMonthString(value: unknown): value is string {
  return typeof value === "string" && MONTH_RE.test(value);
}

export function currentMonth(timeZone: string, now = new Date()): string {
  return todayIn(timeZone, now).slice(0, 7);
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

/** [start, end) of a spa-local month as ISO strings, for database range queries. */
export function monthRange(month: string, timeZone: string): [string, string] {
  return [dayRange(`${month}-01`, timeZone)[0], dayRange(`${shiftMonth(month, 1)}-01`, timeZone)[0]];
}

export type TallyBooking = {
  therapist_id: string | null;
  start_at: string;
  price: number | string;
  status: BookingStatus;
};

export type TherapistTally = {
  id: string;
  name: string;
  active: boolean;
  sessions: number;
  days: number;
  takings: number;
  /** Null when the owner hasn't set that target. */
  sessionsHit: boolean | null;
  daysHit: boolean | null;
};

/**
 * Completed sessions, days worked (spa-local dates with at least one completed session) and
 * takings per therapist. Every active therapist is listed; switched-off ones only if they
 * worked. Busiest first.
 */
export function tallyTherapists(
  bookings: TallyBooking[],
  therapists: Therapist[],
  targets: BonusTargets,
  timeZone: string,
): { rows: TherapistTally[]; unassigned: number } {
  const byTherapist = new Map<string, { sessions: number; dates: Set<string>; takings: number }>();
  let unassigned = 0;

  for (const b of bookings) {
    if (b.status !== "completed") continue;
    if (!b.therapist_id) {
      unassigned += 1;
      continue;
    }
    const t = byTherapist.get(b.therapist_id) ?? { sessions: 0, dates: new Set<string>(), takings: 0 };
    t.sessions += 1;
    t.dates.add(localDateOf(b.start_at, timeZone));
    t.takings += Number(b.price) || 0;
    byTherapist.set(b.therapist_id, t);
  }

  const hit = (value: number, target: number | null) => (target == null ? null : value >= target);

  const rows = therapists
    .filter((t) => t.active || byTherapist.has(t.id))
    .map((t): TherapistTally => {
      const counts = byTherapist.get(t.id);
      const sessions = counts?.sessions ?? 0;
      const days = counts?.dates.size ?? 0;
      return {
        id: t.id,
        name: t.full_name,
        active: t.active,
        sessions,
        days,
        takings: counts?.takings ?? 0,
        sessionsHit: hit(sessions, targets.sessions_per_month),
        daysHit: hit(days, targets.days_per_month),
      };
    })
    .sort((a, b) => b.sessions - a.sessions || a.name.localeCompare(b.name));

  return { rows, unassigned };
}
