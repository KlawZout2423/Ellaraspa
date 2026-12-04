import type { Metadata } from "next";
import Link from "next/link";
import { Reveal, Swap } from "@/components/motion";
import { PageHeader, PanelSkeleton, PaymentBadge, StatusBadge } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { expireStalePayments } from "@/lib/booking-actions";
import { bookingSearchFilters } from "@/lib/customers";
import { getSettings } from "@/lib/data";
import { bedLabel, formatMoney } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatTime } from "@/lib/time";
import type { Booking } from "@/lib/types";

export const metadata: Metadata = { title: "Bookings" };

const VIEWS = {
  upcoming: "Upcoming",
  past: "Past",
  cancelled: "Cancelled",
} as const;
type View = keyof typeof VIEWS;

export default function BookingsPage({ searchParams }: PageProps<"/dashboard/bookings">) {
  return (
    <>
      <PageHeader
        title="Bookings"
        description="Find a customer by name, phone number or booking reference."
        actions={
          <Link href="/dashboard/bookings/new" className="btn-primary btn-sm">
            + New booking
          </Link>
        }
      />
      <div className="p-5 sm:p-8">
        <Reveal fallback={<PanelSkeleton className="h-96" />}>
          <BookingList searchParams={searchParams} />
        </Reveal>
      </div>
    </>
  );
}

async function BookingList({ searchParams }: Pick<PageProps<"/dashboard/bookings">, "searchParams">) {
  await requireStaff();
  // Release abandoned online holds before reception sees the list.
  await expireStalePayments();
  const [params, settings] = await Promise.all([searchParams, getSettings()]);
  const view: View = params.view === "past" || params.view === "cancelled" ? params.view : "upcoming";
  // Strip characters that have meaning in PostgREST filter syntax.
  const q = (typeof params.q === "string" ? params.q : "").replace(/[,()*%\\]/g, " ").trim();

  const supabase = await createClient();
  const nowIso = new Date().toISOString();
  let query = supabase.from("bookings").select("*, therapist:therapists(full_name, active)").limit(100);

  if (view === "cancelled") {
    query = query.eq("status", "cancelled").order("start_at", { ascending: false });
  } else if (view === "past") {
    query = query.neq("status", "cancelled").lt("start_at", nowIso).order("start_at", { ascending: false });
  } else {
    query = query.neq("status", "cancelled").gte("start_at", nowIso).order("start_at");
  }
  if (q) query = query.or(bookingSearchFilters(q).join(","));

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  const bookings = (data ?? []) as Booking[];
  const tz = settings.timezone;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex rounded-full border border-cream-200 bg-white p-1 text-sm">
          {(Object.keys(VIEWS) as View[]).map((v) => (
            <Link
              key={v}
              href={`/dashboard/bookings?view=${v}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
              className={`rounded-full px-4 py-1.5 ${v === view ? "bg-forest-800 text-cream-50" : "text-forest-800 hover:bg-cream-100"}`}
            >
              {VIEWS[v]}
            </Link>
          ))}
        </div>
        <form className="flex flex-1 gap-2" action="/dashboard/bookings">
          <input type="hidden" name="view" value={view} />
          <input
            name="q"
            defaultValue={q}
            placeholder="Name, phone or reference"
            className="field min-w-0 flex-1 sm:max-w-xs"
          />
          <button className="btn-outline btn-sm" type="submit">
            Search
          </button>
        </form>
      </div>

      <Swap id={`${view}:${q}`}>
      {bookings.length === 0 ? (
        <p className="card p-8 text-center text-sm text-stone-500">No bookings found.</p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[40rem] text-sm">
            <thead className="border-b border-cream-200 text-left text-xs tracking-wide text-stone-500 uppercase">
              <tr>
                <th className="px-4 py-3 font-medium">When</th>
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">Treatment</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 text-right font-medium">Price</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cream-200">
              {bookings.map((b) => (
                <tr key={b.id} className="transition-colors hover:bg-cream-50/70">
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <Link href={`/dashboard/bookings/${b.id}`} className="font-medium text-forest-900 hover:text-gold-600">
                      {formatDate(b.start_at, tz, "short")}
                    </Link>
                    <span className="block text-xs text-stone-500">{formatTime(b.start_at, tz)}</span>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-forest-100 font-display text-xs font-semibold text-forest-800">
                        {b.customer_name.trim()[0]?.toUpperCase() || "G"}
                      </span>
                      <div className="min-w-0">
                        <Link href={`/dashboard/bookings/${b.id}`} className="font-medium text-forest-950 hover:text-gold-600">
                          {b.customer_name}
                        </Link>
                        <span className="block text-xs text-stone-500">{b.customer_phone}</span>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="font-medium text-forest-900">{b.service_name}</span>
                    <span className="mt-0.5 flex items-center gap-2 text-xs text-stone-500">
                      <span className="font-mono text-[11px] text-stone-400">{b.reference}</span>
                      <span>· {bedLabel(b.room, settings.capacity)}</span>
                      {b.therapist && <span>· {b.therapist.full_name}</span>}
                    </span>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={b.status} />
                      <PaymentBadge status={b.payment_status ?? "none"} paymentRequired={Boolean(b.payment_required)} />
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-right font-medium text-forest-900">
                    {formatMoney(Number(b.price), settings.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      </Swap>
    </div>
  );
}
