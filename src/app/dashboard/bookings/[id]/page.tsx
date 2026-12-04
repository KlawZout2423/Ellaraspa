import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Reveal } from "@/components/motion";
import { PageHeader, PanelSkeleton, PaymentBadge, StatusBadge } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { expireStalePayments } from "@/lib/booking-actions";
import { getSettings } from "@/lib/data";
import { whatsappHref } from "@/lib/contact";
import { bedLabel, formatMoney, therapistLabel } from "@/lib/format";
import type { PaymentStatus } from "@/lib/payment";
import { bookingLink, confirmationMessage, feedbackMessage, reminderMessage } from "@/lib/messages";
import { sessionActions } from "@/lib/session-actions";
import { siteUrl } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatTime, localDateOf, nowMs, todayIn } from "@/lib/time";
import type { Booking, BookingRequest, Therapist } from "@/lib/types";
import { RequestActions, WhatsAppButton } from "../../follow-up";
import { DetailsForm, RefundControl, RescheduleForm, StatusActions } from "./booking-controls";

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
  const staff = await requireStaff();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  // Keep the badge honest: abandoned online holds expire before staff act on them.
  await expireStalePayments();
  const supabase = await createClient();
  const [{ data }, { data: requestData }, { data: therapistData }, { data: feedbackData }, settings] = await Promise.all([
    supabase
      .from("bookings")
      .select(
        "*, therapist:therapists(full_name, active), setter:profiles!bookings_therapist_set_by_fkey(full_name)",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase.from("booking_requests").select("*").eq("booking_id", id).eq("status", "open").maybeSingle(),
    supabase.from("therapists").select("id, full_name, active").eq("active", true).order("sort_order").order("full_name"),
    supabase.from("feedback").select("id").eq("booking_id", id).maybeSingle(),
    getSettings(),
  ]);
  const booking = data as (Booking & { setter: { full_name: string } | null }) | null;
  if (!booking) notFound();
  const request = requestData as BookingRequest | null;
  const paymentStatus: PaymentStatus = booking.payment_status ?? "none";
  const canRefund =
    Boolean(booking.payment_required) && (paymentStatus === "paid" || paymentStatus === "anomaly");

  // Who can be chosen: everyone active, plus this booking's therapist even if switched off.
  const therapists = (therapistData ?? []) as Pick<Therapist, "id" | "full_name" | "active">[];
  if (booking.therapist_id && booking.therapist && !therapists.some((t) => t.id === booking.therapist_id)) {
    therapists.push({ id: booking.therapist_id, ...booking.therapist });
  }
  const { data: busyData } = await supabase
    .from("bookings")
    .select("therapist_id")
    .eq("start_at", booking.start_at)
    .neq("id", booking.id)
    .not("status", "in", "(cancelled,no_show)")
    .not("therapist_id", "is", null);
  const busyIds = (busyData ?? []).map((b) => b.therapist_id as string);

  const tz = settings.timezone;
  const setByNote =
    booking.therapist_id && booking.therapist_set_at
      ? `Set by ${booking.setter?.full_name ?? "staff"} · ${formatDate(booking.therapist_set_at, tz, "short")}, ${formatTime(booking.therapist_set_at, tz)}`
      : null;
  const date = localDateOf(booking.start_at, tz);
  const started = new Date(booking.start_at).getTime() <= nowMs();
  const details = {
    spaName: settings.spa_name,
    customerName: booking.customer_name,
    serviceName: booking.service_name,
    when: `${formatDate(booking.start_at, tz)} at ${formatTime(booking.start_at, tz)}`,
    reference: booking.reference,
    address: settings.address,
    link: bookingLink(siteUrl(), booking.reference),
    paid: paymentStatus === "paid",
  };

  return (
    <>
      <PageHeader
        title={booking.customer_name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={booking.status} />
            <PaymentBadge status={paymentStatus} paymentRequired={Boolean(booking.payment_required)} />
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
          <Item label="Bed" value={bedLabel(booking.room, settings.capacity)} />
          <Item
            label="Therapist"
            value={
              booking.therapist ? (
                therapistLabel(booking.therapist)
              ) : (
                <span className="text-stone-400">Not chosen yet</span>
              )
            }
          />
          <Item label="Price" value={formatMoney(Number(booking.price), settings.currency)} />
          {booking.corporate_code && Number(booking.discount_amount ?? 0) > 0 && (
            <Item
              label="Corporate discount"
              value={`${booking.corporate_company ? `${booking.corporate_company} (${booking.corporate_code})` : booking.corporate_code} · −${formatMoney(Number(booking.discount_amount), settings.currency)} (from ${formatMoney(Number(booking.original_price ?? booking.price), settings.currency)})`}
            />
          )}
          <Item
            label="Phone"
            value={
              <a href={`tel:${booking.customer_phone.replace(/\s/g, "")}`} className="text-forest-800 underline">
                {booking.customer_phone}
              </a>
            }
          />
          {booking.customer_email && <Item label="Email" value={booking.customer_email} />}
          {booking.terms_version && booking.terms_accepted_at && (
            <Item
              label="Agreed to terms"
              value={`${booking.terms_version} · ${formatDate(booking.terms_accepted_at, tz)} ${formatTime(booking.terms_accepted_at, tz)}`}
            />
          )}
          {booking.notes && <Item label="Notes" value={<span className="whitespace-pre-line">{booking.notes}</span>} />}
        </dl>

        <div className="space-y-6">
          {paymentStatus === "anomaly" && (
            <section className="card border-l-4 border-l-red-600 bg-red-50 p-6">
              <h2 className="font-display text-xl text-red-900">Needs review</h2>
              <p className="mt-2 text-sm text-red-900">
                Hubtel reported payment for a booking that was no longer payable, or for a different amount. The money
                has not been marked as paid. Check it before contacting the guest.
              </p>
              <p className="mt-3 text-xs text-red-800">
                Hubtel transaction:{" "}
                <span className="font-mono">{booking.payment_transaction_id || "Not stored"}</span>
              </p>
            </section>
          )}
          {canRefund && staff.role === "owner" && (
            <Panel title="Payment">
              <RefundControl id={booking.id} />
            </Panel>
          )}
          {request && (
            <section className="card border-l-4 border-l-gold-500 p-6">
              <h2 className="font-display text-xl text-forest-900">
                Guest asks to {request.kind === "cancel" ? "cancel" : "change the time"}
              </h2>
              {request.message && (
                <p className="mt-2 text-sm whitespace-pre-line text-forest-900">&ldquo;{request.message}&rdquo;</p>
              )}
              <p className="mt-2 mb-4 text-xs text-stone-500">
                {request.kind === "change"
                  ? "Moving the booking below closes this request. Let the guest know either way."
                  : "Let the guest know either way."}
              </p>
              <RequestActions requestId={request.id} bookingId={booking.id} kind={request.kind} />
            </section>
          )}
          <Panel title="Status">
            <StatusActions
              key={`${booking.therapist_id ?? ""}-${booking.status}`}
              id={booking.id}
              status={booking.status}
              started={started}
              therapistId={booking.therapist_id ?? null}
              therapists={therapists}
              busyIds={busyIds}
              isOwner={staff.role === "owner"}
              setByNote={setByNote}
            />
          </Panel>
          {booking.status === "confirmed" && !started && (
            <Panel title="Message the guest">
              <div className="flex flex-wrap gap-2">
                <WhatsAppButton
                  bookingId={booking.id}
                  field="acknowledged_at"
                  href={whatsappHref(booking.customer_phone, confirmationMessage(details))}
                >
                  Send confirmation
                </WhatsAppButton>
                <WhatsAppButton
                  bookingId={booking.id}
                  field="reminded_at"
                  href={whatsappHref(booking.customer_phone, reminderMessage(details))}
                >
                  Send reminder
                </WhatsAppButton>
              </div>
            </Panel>
          )}
          {booking.status === "completed" && !feedbackData && (
            <Panel title="Ask for feedback">
              <p className="mb-3 text-sm text-stone-500">
                Sends a thank-you with a link to their booking page, where they can rate the visit.
              </p>
              <WhatsAppButton href={whatsappHref(booking.customer_phone, feedbackMessage(details))}>
                Ask for feedback
              </WhatsAppButton>
            </Panel>
          )}
          {sessionActions(booking.status, { started, isOwner: staff.role === "owner" }).reschedule && (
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
