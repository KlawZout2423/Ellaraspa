import type { Metadata } from "next";
import Link from "next/link";
import { Reveal, Swap } from "@/components/motion";
import { PageHeader, PanelSkeleton, PaymentBadge, StatusBadge } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { expireStalePayments } from "@/lib/booking-actions";
import { getSettings } from "@/lib/data";
import { stillBookable } from "@/lib/booking-days";
import { daySummary, openSlotsNote } from "@/lib/day-summary";
import { bedLabel, formatMoney, therapistLabel } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { addDays, dayRange, formatDate, formatHour, isDateString, localHourOf, nowMs, todayIn, zonedToUtc } from "@/lib/time";
import type { Booking } from "@/lib/types";
import { DatePicker } from "./date-picker";
import { NeedsAttention } from "./needs-attention";
import { Calendar, Clock, Sparkles, TrendingUp } from "lucide-react";

export const metadata: Metadata = { title: "Schedule" };

export default function SchedulePage({ searchParams }: PageProps<"/dashboard">) {
  return (
    <Reveal
      fallback={
        <>
          <PageHeader title="Schedule" />
          <div className="p-5 sm:p-8">
            <PanelSkeleton className="h-[32rem]" />
          </div>
        </>
      }
    >
      <Schedule searchParams={searchParams} />
    </Reveal>
  );
}

async function Schedule({ searchParams }: Pick<PageProps<"/dashboard">, "searchParams">) {
  await requireStaff();
  // Release abandoned online holds before reception reads the daily schedule.
  await expireStalePayments();
  const [{ date: dateParam }, settings] = await Promise.all([searchParams, getSettings()]);
  const tz = settings.timezone;
  const today = todayIn(tz);
  const date = isDateString(dateParam) ? dateParam : today;

  const [from, to] = dayRange(date, tz);
  const supabase = await createClient();
  let { data, error } = await supabase
    .from("bookings")
    .select("*, therapist:therapists(full_name, active)")
    .gte("start_at", from)
    .lt("start_at", to)
    .order("start_at")
    .order("room");
  if (error && error.message.includes("fetch failed")) {
    const retry = await supabase
      .from("bookings")
      .select("*, therapist:therapists(full_name, active)")
      .gte("start_at", from)
      .lt("start_at", to)
      .order("start_at")
      .order("room");
    data = retry.data;
    error = retry.error;
  }
  if (error && !error.message.includes("fetch failed")) throw new Error(error.message);
  const bookings = (data ?? []) as Booking[];

  const active = bookings.filter((b) => b.status !== "cancelled");
  const cancelledCount = bookings.length - active.length;
  const hours = Array.from(
    { length: settings.close_hour - settings.open_hour },
    (_, i) => settings.open_hour + i,
  );
  const now = nowMs();

  const summary = daySummary(bookings);
  const totalSlots = hours.length * settings.capacity;
  // A no-show still holds its bed, so it counts here but not as a visit or revenue.
  const occupancyPercent = totalSlots > 0 ? Math.round((active.length / totalSlots) * 100) : 0;
  const remainingSlots = hours.reduce((sum, hour) => {
    if (!stillBookable(zonedToUtc(date, hour, tz).toISOString(), now, true)) return sum;
    const inSlot = active.filter((b) => localHourOf(b.start_at, tz) === hour).length;
    return sum + Math.max(settings.capacity - inSlot, 0);
  }, 0);

  return (
    <>
      <PageHeader
        title={date === today ? "Today" : formatDate(date, tz, "short")}
        description={
          <>
            {formatDate(date, tz)} · {active.length} appointment{active.length === 1 ? "" : "s"}
            {cancelledCount > 0 && ` · ${cancelledCount} cancelled`}
          </>
        }
        actions={
          <>
            <Link
              href={`/dashboard?date=${addDays(date, -1)}`}
              transitionTypes={["nav-back"]}
              className="btn-outline btn-sm"
              aria-label="Previous day"
            >
              ←
            </Link>
            {date !== today && (
              <Link
                href="/dashboard"
                transitionTypes={[date > today ? "nav-back" : "nav-forward"]}
                className="btn-outline btn-sm"
              >
                Today
              </Link>
            )}
            <Link
              href={`/dashboard?date=${addDays(date, 1)}`}
              transitionTypes={["nav-forward"]}
              className="btn-outline btn-sm"
              aria-label="Next day"
            >
              →
            </Link>
            <DatePicker value={date} />
            <Link href={`/dashboard/bookings/new?date=${date < today ? today : date}`} className="btn-primary btn-sm">
              + New booking
            </Link>
          </>
        }
      />

      <Swap id={date}>
      <div className="space-y-6 p-5 sm:p-8">
        {date === today && <NeedsAttention settings={settings} />}

        {/* Executive Pulse / Day Summary */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="card border-l-4 border-l-forest-800 bg-white p-5">
            <div className="flex items-center justify-between text-stone-500">
              <span className="text-[11px] font-semibold tracking-wider text-stone-600 uppercase">Booked Visits</span>
              <Calendar className="h-4 w-4 text-forest-700" />
            </div>
            <p className="mt-2 font-display text-3xl text-forest-950">{summary.visits}</p>
            <p className="mt-1 text-xs text-stone-500">
              {openSlotsNote(remainingSlots, date, today)}
              {summary.noShows > 0 && ` · ${summary.noShows} no-show${summary.noShows === 1 ? "" : "s"}`}
            </p>
          </div>

          <div className="card border-l-4 border-l-gold-500 bg-white p-5">
            <div className="flex items-center justify-between text-stone-500">
              <span className="text-[11px] font-semibold tracking-wider text-stone-600 uppercase">Day Occupancy</span>
              <Clock className="h-4 w-4 text-gold-600" />
            </div>
            <p className="mt-2 font-display text-3xl text-forest-950">{occupancyPercent}%</p>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-cream-200">
              <div
                className="h-full bg-gold-500 transition-all duration-500"
                style={{ width: `${Math.min(occupancyPercent, 100)}%` }}
              />
            </div>
          </div>

          <div className="card border-l-4 border-l-forest-600 bg-white p-5">
            <div className="flex items-center justify-between text-stone-500">
              <span className="text-[11px] font-semibold tracking-wider text-stone-600 uppercase">Projected Revenue</span>
              <TrendingUp className="h-4 w-4 text-forest-700" />
            </div>
            <p className="mt-2 font-display text-3xl text-forest-950">
              {formatMoney(summary.revenue, settings.currency)}
            </p>
            <p className="mt-1 text-xs text-stone-500">
              {summary.completed} completed · {summary.inSpa} in spa
            </p>
          </div>

          <div className="card border-l-4 border-l-stone-400 bg-white p-5">
            <div className="flex items-center justify-between text-stone-500">
              <span className="text-[11px] font-semibold tracking-wider text-stone-600 uppercase">Treatment Room</span>
              <Sparkles className="h-4 w-4 text-stone-600" />
            </div>
            <p className="mt-2 font-display text-3xl text-forest-950">
              {settings.capacity === 1 ? "1 bed" : `${settings.capacity} beds`}
            </p>
            <p className="mt-1 text-xs text-stone-500">
              Up to {settings.capacity} guest{settings.capacity === 1 ? "" : "s"} at a time
            </p>
          </div>
        </div>

        {/* Schedule Timeline Grid */}
        <div className="card divide-y divide-cream-200 overflow-hidden">
          {hours.map((hour) => {
            const slotStart = zonedToUtc(date, hour, tz);
            const inSlot = active.filter((b) => localHourOf(b.start_at, tz) === hour);
            const free = Math.max(settings.capacity - inSlot.length, 0);
            const past = slotStart.getTime() <= now;
            const isNow = now >= slotStart.getTime() && now < slotStart.getTime() + 3_600_000;
            // Walk-ins can still be booked into the hour under way.
            const bookable = stillBookable(slotStart.toISOString(), now, true);

            return (
              <div
                key={hour}
                className={`flex flex-col gap-3 px-5 py-4 transition-colors sm:flex-row sm:items-start ${
                  isNow ? "bg-gold-100/40" : past ? "bg-cream-50/60" : "hover:bg-cream-50/30"
                }`}
              >
                <div className="w-24 shrink-0 pt-1 text-sm">
                  <span className={past && !isNow ? "text-stone-400" : "font-medium text-forest-900"}>
                    {formatHour(hour)}
                  </span>
                  {isNow && <span className="ml-2 rounded bg-gold-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-gold-700 uppercase">Now</span>}
                  {free === 0 && bookable && (
                    <p className="mt-1 text-[11px] font-medium text-gold-700">Fully booked</p>
                  )}
                </div>
                <div
                  className={
                    inSlot.length > 0
                      ? "grid flex-1 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(18rem,1fr))]"
                      : "flex flex-1 flex-wrap items-center gap-3"
                  }
                >
                  {inSlot.map((b) => (
                    <Link
                      key={b.id}
                      href={`/dashboard/bookings/${b.id}`}
                      className="group relative flex flex-col justify-between rounded-xl border border-cream-300 bg-white p-4 shadow-xs transition hover:-translate-y-0.5 hover:border-gold-400 hover:shadow-md sm:px-5 sm:py-4"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-forest-950 group-hover:text-forest-700">
                            {b.customer_name}
                          </p>
                          <p className="mt-0.5 truncate text-xs font-medium text-gold-700">
                            {b.service_name}
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                          <StatusBadge status={b.status} />
                          {b.payment_required && (
                            <PaymentBadge
                              status={b.payment_status ?? "none"}
                              paymentRequired={Boolean(b.payment_required)}
                            />
                          )}
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-cream-100 pt-2.5 text-xs text-stone-500">
                        <span className="inline-flex items-center gap-1.5 font-medium text-forest-800">
                          <span className="h-1.5 w-1.5 rounded-full bg-forest-600" />
                          {bedLabel(b.room, settings.capacity)}
                          {b.therapist ? (
                            <span>· {therapistLabel(b.therapist)}</span>
                          ) : (
                            <span className="font-normal text-stone-400">· No therapist</span>
                          )}
                        </span>
                        <span className="font-semibold text-forest-900">{formatMoney(Number(b.price), settings.currency)}</span>
                      </div>
                    </Link>
                  ))}
                  {free > 0 &&
                    (!bookable ? (
                      inSlot.length === 0 && <span className="pt-1 text-xs text-stone-400">—</span>
                    ) : (
                      <Link
                        href={`/dashboard/bookings/new?date=${date}&start=${encodeURIComponent(slotStart.toISOString())}`}
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-dashed border-forest-300 bg-forest-50/40 px-4 py-3 text-xs font-medium text-forest-700 transition hover:border-forest-600 hover:bg-forest-100"
                      >
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-forest-200/60 font-bold text-forest-800">
                          +
                        </span>
                        <span>Book walk-in ({free} free)</span>
                      </Link>
                    ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      </Swap>
    </>
  );
}
