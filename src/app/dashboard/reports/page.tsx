import type { Metadata } from "next";
import Link from "next/link";
import { Reveal, Swap } from "@/components/motion";
import { PageHeader, PanelSkeleton } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { formatMoney } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { addDays, dayRange, formatDate, formatHour, localHourOf, todayIn } from "@/lib/time";
import { currentMonth, isMonthString } from "@/lib/therapist-report";
import type { Booking } from "@/lib/types";
import { TherapistSection } from "./therapist-section";

export const metadata: Metadata = { title: "Reports" };

const RANGES = [7, 30, 90] as const;

export default function ReportsPage({ searchParams }: PageProps<"/dashboard/reports">) {
  return (
    <>
      <PageHeader title="Reports" description="How the spa is doing, based on appointments." />
      <div className="p-5 sm:p-8">
        <Reveal fallback={<PanelSkeleton className="h-[32rem]" />}>
          <Report searchParams={searchParams} />
        </Reveal>
      </div>
    </>
  );
}

async function Report({ searchParams }: Pick<PageProps<"/dashboard/reports">, "searchParams">) {
  await requireOwner();
  const [params, settings] = await Promise.all([searchParams, getSettings()]);
  const days = RANGES.find((r) => String(r) === params.days) ?? 30;
  const tz = settings.timezone;
  const today = todayIn(tz);
  const thisMonth = currentMonth(tz);
  const month = isMonthString(params.month) && params.month < thisMonth ? params.month : thisMonth;
  const firstDay = addDays(today, -(days - 1));
  const [from] = dayRange(firstDay, tz);
  const [, to] = dayRange(today, tz);
  const [upcomingFrom, upcomingTo] = [new Date().toISOString(), dayRange(addDays(today, 7), tz)[1]];

  const supabase = await createClient();
  const [periodRes, upcomingRes] = await Promise.all([
    supabase
      .from("bookings")
      .select("service_name, price, status, source, start_at")
      .gte("start_at", from)
      .lt("start_at", to)
      .limit(10000),
    supabase
      .from("bookings")
      .select("price", { count: "exact" })
      .eq("status", "confirmed")
      .gte("start_at", upcomingFrom)
      .lt("start_at", upcomingTo),
  ]);
  if (periodRes.error) throw new Error(periodRes.error.message);
  if (upcomingRes.error) throw new Error(upcomingRes.error.message);

  const rows = (periodRes.data ?? []) as Pick<Booking, "service_name" | "price" | "status" | "source" | "start_at">[];
  const money = (n: number) => formatMoney(n, settings.currency);

  const nonCancelled = rows.filter((b) => b.status !== "cancelled");
  const completed = rows.filter((b) => b.status === "completed");
  const cancelled = rows.length - nonCancelled.length;
  const noShows = rows.filter((b) => b.status === "no_show").length;
  const revenue = completed.reduce((sum, b) => sum + Number(b.price), 0);
  const online = nonCancelled.filter((b) => b.source === "online").length;
  const upcomingValue = (upcomingRes.data ?? []).reduce((sum, b) => sum + Number(b.price), 0);
  const pct = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : "–");

  const byService = new Map<string, { count: number; revenue: number }>();
  for (const b of nonCancelled) {
    const s = byService.get(b.service_name) ?? { count: 0, revenue: 0 };
    s.count += 1;
    if (b.status === "completed") s.revenue += Number(b.price);
    byService.set(b.service_name, s);
  }
  const services = [...byService.entries()].sort((a, b) => b[1].count - a[1].count);
  const maxService = Math.max(1, ...services.map(([, s]) => s.count));

  const byHour = new Map<number, number>();
  for (const b of nonCancelled) {
    const h = localHourOf(b.start_at, tz);
    byHour.set(h, (byHour.get(h) ?? 0) + 1);
  }
  const hours = Array.from({ length: settings.close_hour - settings.open_hour }, (_, i) => settings.open_hour + i);
  const maxHour = Math.max(1, ...byHour.values());

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-stone-500">
          {formatDate(firstDay, tz, "short")} – {formatDate(today, tz, "short")}
        </p>
        <div className="flex rounded-full border border-cream-200 bg-white p-1 text-sm">
          {RANGES.map((r) => (
            <Link
              key={r}
              href={`/dashboard/reports?days=${r}&month=${month}`}
              className={`rounded-full px-4 py-1.5 ${r === days ? "bg-forest-800 text-cream-50" : "text-forest-800 hover:bg-cream-100"}`}
            >
              {r} days
            </Link>
          ))}
        </div>
      </div>

      <Swap id={String(days)}>
      <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Revenue (completed)" value={money(revenue)} note={`${completed.length} treatments completed`} />
        <Stat label="Appointments" value={String(nonCancelled.length)} note={`${pct(online, nonCancelled.length)} booked online`} />
        <Stat label="Cancellations" value={String(cancelled)} note={`${pct(cancelled, rows.length)} of all bookings · ${noShows} no-shows`} />
        <Stat
          label="Next 7 days"
          value={String(upcomingRes.count ?? 0)}
          note={`${money(upcomingValue)} expected`}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="card p-6">
          <h2 className="font-display text-xl text-forest-900">Treatments</h2>
          {services.length === 0 ? (
            <p className="mt-4 text-sm text-stone-500">No appointments in this period.</p>
          ) : (
            <table className="mt-4 w-full text-sm">
              <thead className="text-left text-xs tracking-wide text-stone-500 uppercase">
                <tr>
                  <th className="pb-2 font-medium">Treatment</th>
                  <th className="w-2/5 pb-2 font-medium">
                    <span className="sr-only">Share</span>
                  </th>
                  <th className="pb-2 text-right font-medium">Booked</th>
                  <th className="pb-2 text-right font-medium">Revenue</th>
                </tr>
              </thead>
              <tbody>
                {services.map(([name, s]) => (
                  <tr key={name} className="group" title={`${name}: ${s.count} booked, ${money(s.revenue)} completed`}>
                    <td className="py-2 pr-3 text-forest-900">{name}</td>
                    <td className="py-2 pr-3">
                      <Bar value={s.count} max={maxService} />
                    </td>
                    <td className="py-2 text-right tabular-nums">{s.count}</td>
                    <td className="py-2 pl-3 text-right tabular-nums text-stone-600">{money(s.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="card p-6">
          <h2 className="font-display text-xl text-forest-900">Busiest hours</h2>
          <table className="mt-4 w-full text-sm">
            <thead className="sr-only">
              <tr>
                <th>Hour</th>
                <th>Share</th>
                <th>Appointments</th>
              </tr>
            </thead>
            <tbody>
              {hours.map((h) => {
                const n = byHour.get(h) ?? 0;
                return (
                  <tr key={h} title={`${formatHour(h)}: ${n} appointment${n === 1 ? "" : "s"}`}>
                    <td className="w-20 py-1 pr-3 text-stone-500">{formatHour(h)}</td>
                    <td className="py-1 pr-3">
                      <Bar value={n} max={maxHour} />
                    </td>
                    <td className="w-10 py-1 text-right tabular-nums">{n}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </div>
      </div>
      </Swap>

      <TherapistSection month={month} days={days} settings={settings} />
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="card p-5">
      <p className="text-xs tracking-wide text-stone-500 uppercase">{label}</p>
      <p className="mt-2 font-display text-4xl text-forest-900 tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-stone-500">{note}</p>
    </div>
  );
}

function Bar({ value, max }: { value: number; max: number }) {
  return (
    <div className="h-2.5 w-full rounded-full bg-cream-100">
      <div
        className="draw h-full origin-left rounded-full bg-forest-600 transition-colors group-hover:bg-forest-800"
        style={{ width: `${(value / max) * 100}%` }}
      />
    </div>
  );
}
