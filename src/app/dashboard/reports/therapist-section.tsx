import Link from "next/link";
import { formatMoney } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { currentMonth, monthRange, shiftMonth, tallyTherapists, type TallyBooking } from "@/lib/therapist-report";
import type { BonusTargets, Settings, Therapist } from "@/lib/types";
import { TargetsForm } from "./targets-form";

const NO_TARGETS: BonusTargets = { sessions_per_month: null, days_per_month: null };

function monthLabel(month: string): string {
  return new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${month}-01T12:00:00Z`),
  );
}

/** Each therapist's completed sessions, days worked and takings for one month, against the bonus targets. */
export async function TherapistSection({ month, days, settings }: { month: string; days: number; settings: Settings }) {
  const tz = settings.timezone;
  const [from, to] = monthRange(month, tz);
  const supabase = await createClient();
  const [bookingsRes, therapistsRes, targetsRes] = await Promise.all([
    supabase
      .from("bookings")
      .select("therapist_id, start_at, price, status")
      .eq("status", "completed")
      .gte("start_at", from)
      .lt("start_at", to)
      .limit(10000),
    supabase.from("therapists").select("*"),
    supabase.from("bonus_targets").select("sessions_per_month, days_per_month").eq("id", 1).maybeSingle(),
  ]);
  if (bookingsRes.error) throw new Error(bookingsRes.error.message);
  if (therapistsRes.error) throw new Error(therapistsRes.error.message);
  if (targetsRes.error) throw new Error(targetsRes.error.message);

  const targets = (targetsRes.data as BonusTargets | null) ?? NO_TARGETS;
  const { rows, unassigned } = tallyTherapists(
    (bookingsRes.data ?? []) as TallyBooking[],
    (therapistsRes.data ?? []) as Therapist[],
    targets,
    tz,
  );
  const isCurrent = month >= currentMonth(tz);
  const link = (m: string) => `/dashboard/reports?days=${days}&month=${m}`;
  const money = (n: number) => formatMoney(n, settings.currency);

  return (
    <section className="card p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl text-forest-900">Therapists</h2>
          <p className="text-sm text-stone-500">Completed sessions only. A day counts when they finished at least one.</p>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Link href={link(shiftMonth(month, -1))} className="btn-outline btn-sm" aria-label="Previous month">
            ‹
          </Link>
          <span className="min-w-32 text-center font-medium text-forest-900">{monthLabel(month)}</span>
          {isCurrent ? (
            <span className="w-9" aria-hidden="true" />
          ) : (
            <Link href={link(shiftMonth(month, 1))} className="btn-outline btn-sm" aria-label="Next month">
              ›
            </Link>
          )}
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-stone-500">Add therapists on the Staff page.</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs tracking-wide text-stone-500 uppercase">
              <tr>
                <th className="pb-2 font-medium">Therapist</th>
                <th className="pb-2 text-right font-medium">Sessions</th>
                <th className="pb-2 text-right font-medium">Days</th>
                <th className="pb-2 text-right font-medium">Takings</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cream-100">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 pr-3 text-forest-900">
                    {r.name}
                    {!r.active && <span className="text-stone-400"> (switched off)</span>}
                  </td>
                  <td className="py-2.5 text-right tabular-nums">
                    <Progress value={r.sessions} target={targets.sessions_per_month} hit={r.sessionsHit} />
                  </td>
                  <td className="py-2.5 text-right tabular-nums">
                    <Progress value={r.days} target={targets.days_per_month} hit={r.daysHit} />
                  </td>
                  <td className="py-2.5 pl-3 text-right tabular-nums text-stone-600">{money(r.takings)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {unassigned > 0 && (
        <p className="mt-3 text-xs text-stone-500">
          {unassigned} completed session{unassigned === 1 ? "" : "s"} this month {unassigned === 1 ? "has" : "have"} no
          therapist.
        </p>
      )}

      <div className="mt-6 border-t border-cream-200 pt-5">
        <h3 className="mb-1 font-medium text-forest-900">Bonus targets</h3>
        <p className="mb-3 text-sm text-stone-500">The same monthly targets for every therapist. Leave a box empty for no target.</p>
        <TargetsForm targets={targets} />
      </div>
    </section>
  );
}

function Progress({ value, target, hit }: { value: number; target: number | null; hit: boolean | null }) {
  return (
    <span className="inline-flex items-center justify-end gap-2">
      {hit && (
        <span className="rounded-full bg-gold-100 px-2 py-0.5 text-[11px] font-medium text-gold-800">Target hit</span>
      )}
      <span>{target == null ? value : `${value} / ${target}`}</span>
    </span>
  );
}
