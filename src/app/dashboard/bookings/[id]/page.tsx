import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Reveal } from "@/components/motion";
import { PageHeader, PanelSkeleton, StatusBadge } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { formatMoney } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatTime, localDateOf, nowMs, todayIn } from "@/lib/time";
import type { Booking } from "@/lib/types";
import { DetailsForm, RescheduleForm, StatusActions } from "./booking-controls";

export const metadata: Metadata = { title: "Booking" };

export default function BookingPage({ params }: PageProps<"/dashboard/bookings/[id]">) {
  return (
    <Reveal
      fallback={
        <>
          <PageHeader title="Booking" />
          <div className="p-5 sm:p-8">
            <PanelSkeleton className="h-96" />
          </div>
        </>
      }
    >
      <BookingDetail params={params} />
    </Reveal>
  );
}

async function BookingDetail({ params }: Pick<PageProps<"/dashboard/bookings/[id]">, "params">) {
  await requireStaff();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const [{ data }, settings] = await Promise.all([
    supabase.from("bookings").select("*").eq("id", id).maybeSingle(),
    getSettings(),
  ]);
  const booking = data as Booking | null;
  if (!booking) notFound();

  const tz = settings.timezone;
  const date = localDateOf(booking.start_at, tz);
  const started = new Date(booking.start_at).getTime() <= nowMs();

  return (
    <>
      <PageHeader
        title={booking.customer_name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={booking.status} />
            <span className="font-mono">{booking.reference}</span>
            <span>· booked {booking.source === "online" ? "online" : "by staff"}</span>
          </span>
        }
        actions={
          <Link href={`/dashboard?date=${date}`} className="btn-outline btn-sm">
            View day
          </Link>
        }
      />

      <div className="grid gap-6 p-5 sm:p-8 lg:grid-cols-[22rem_1fr]">
        <dl className="card h-fit divide-y divide-cream-200 px-6 py-2 text-sm">
          <Item label="Treatment" value={booking.service_name} />
          <Item label="Date" value={formatDate(booking.start_at, tz)} />
          <Item label="Time" value={`${formatTime(booking.start_at, tz)} – ${formatTime(booking.end_at, tz)}`} />
          <Item label="Room" value={settings.capacity === 1 ? "Private Room" : `Room ${booking.room}`} />
          <Item label="Price" value={formatMoney(Number(booking.price), settings.currency)} />
          <Item
            label="Phone"
            value={
              <a href={`tel:${booking.customer_phone.replace(/\s/g, "")}`} className="text-forest-800 underline">
                {booking.customer_phone}
              </a>
            }
          />
          {booking.customer_email && <Item label="Email" value={booking.customer_email} />}
          {booking.notes && <Item label="Notes" value={<span className="whitespace-pre-line">{booking.notes}</span>} />}
        </dl>

        <div className="space-y-6">
          <Panel title="Status">
            <StatusActions id={booking.id} status={booking.status} started={started} />
          </Panel>
          {booking.status === "confirmed" && !started && (
            <Panel title="Reschedule">
              <RescheduleForm
                id={booking.id}
                currentStart={booking.start_at}
                currentDate={date}
                today={todayIn(tz)}
                maxDaysAhead={settings.max_days_ahead}
                timezone={tz}
              />
            </Panel>
          )}
          {booking.status !== "cancelled" && (
            <Panel title="Customer details">
              <DetailsForm booking={booking} />
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card p-6">
      <h2 className="mb-4 font-display text-xl text-forest-900">{title}</h2>
      {children}
    </section>
  );
}

function Item({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-3">
      <dt className="text-stone-500">{label}</dt>
      <dd className="text-right text-forest-900">{value}</dd>
    </div>
  );
}
