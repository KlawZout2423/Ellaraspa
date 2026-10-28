import type { Metadata } from "next";
import Link from "next/link";
import { Reveal, Swap } from "@/components/motion";
import { PageHeader, PanelSkeleton, StatusBadge } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { addDays, dayRange, formatDate, formatHour, isDateString, localHourOf, nowMs, todayIn, zonedToUtc } from "@/lib/time";
import type { Booking } from "@/lib/types";
import { DatePicker } from "./date-picker";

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
  const [{ date: dateParam }, settings] = await Promise.all([searchParams, getSettings()]);
  const tz = settings.timezone;
  const today = todayIn(tz);
  const date = isDateString(dateParam) ? dateParam : today;

  const [from, to] = dayRange(date, tz);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .select("*")
    .gte("start_at", from)
    .lt("start_at", to)
    .order("start_at")
    .order("room");
  if (error) throw new Error(error.message);
  const bookings = (data ?? []) as Booking[];

  const active = bookings.filter((b) => b.status !== "cancelled");
  const cancelledCount = bookings.length - active.length;
  const hours = Array.from(
    { length: settings.close_hour - settings.open_hour },
    (_, i) => settings.open_hour + i,
  );
  const now = nowMs();

  return (
    <>
      <PageHeader
        title={date === today ? "Today" : formatDate(date, tz, "short")}
        description={
          <>
            {formatDate(date, tz)} · {active.length} booking{active.length === 1 ? "" : "s"}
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
            <Link href={`/dashboard/bookings/new?date=${date}`} className="btn-primary btn-sm">
              + New booking
            </Link>
          </>
        }
      />

      <Swap id={date}>
      <div className="p-5 sm:p-8">
        <div className="card divide-y divide-cream-200 overflow-hidden">
          {hours.map((hour) => {
            const slotStart = zonedToUtc(date, hour, tz);
            const inSlot = active.filter((b) => localHourOf(b.start_at, tz) === hour);
            const free = Math.max(settings.capacity - inSlot.length, 0);
            const past = slotStart.getTime() <= now;
            const isNow = now >= slotStart.getTime() && now < slotStart.getTime() + 3_600_000;

            return (
              <div
                key={hour}
                className={`flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-start ${isNow ? "bg-gold-100/50" : past ? "bg-cream-50" : ""}`}
              >
                <div className="w-24 shrink-0 pt-1 text-sm">
                  <span className={past && !isNow ? "text-stone-400" : "font-medium text-forest-900"}>
                    {formatHour(hour)}
                  </span>
                  {isNow && <span className="ml-2 text-[10px] font-medium text-gold-600 uppercase">Now</span>}
                </div>
                <div className="flex flex-1 flex-wrap gap-2">
                  {inSlot.map((b) => (
                    <Link
                      key={b.id}
                      href={`/dashboard/bookings/${b.id}`}
                      className="min-w-48 flex-1 rounded-lg border border-cream-200 bg-white px-3 py-2 transition hover:border-gold-400 hover:shadow-sm sm:max-w-64"
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium text-forest-900">{b.customer_name}</span>
                        <StatusBadge status={b.status} />
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-stone-500">
                        {b.service_name} · Room {b.room}
                      </span>
                    </Link>
                  ))}
                  {free > 0 &&
                    (past ? (
                      inSlot.length === 0 && <span className="pt-1 text-xs text-stone-400">—</span>
                    ) : (
                      <Link
                        href={`/dashboard/bookings/new?date=${date}&start=${encodeURIComponent(slotStart.toISOString())}`}
                        className="flex items-center rounded-lg border border-dashed border-forest-300 px-3 py-2 text-xs text-forest-600 hover:border-forest-600 hover:bg-forest-50"
                      >
                        + {free} free
                      </Link>
                    ))}
                  {free === 0 && !past && (
                    <span className="flex items-center px-1 text-xs font-medium text-gold-600">Full</span>
                  )}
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
