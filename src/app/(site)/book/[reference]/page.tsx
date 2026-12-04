import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Reveal } from "@/components/motion";
import { CalendarPlus, Check, MapPin, MessageCircle, Phone } from "lucide-react";
import { expireStalePayments } from "@/lib/booking-actions";
import { telHref, whatsappHref } from "@/lib/contact";
import { getSettings } from "@/lib/data";
import { formatPrice, paymentLabel, PAYMENT_STYLE } from "@/lib/format";
import { spaNoticeMessage } from "@/lib/messages";
import { paymentStateMessage, type PaymentStatus } from "@/lib/payment";
import { serviceImage } from "@/lib/service-images";
import { createPublicClient } from "@/lib/supabase/server";
import { formatDate, formatTime, nowMs } from "@/lib/time";
import type { BookingStatus } from "@/lib/types";
import { FeedbackForm } from "./feedback-form";
import { PaymentControl } from "./payment-control";
import { RequestForm } from "./request-form";

export const metadata: Metadata = { title: "Your booking", robots: { index: false } };

export default function BookingStatusPage({ params }: PageProps<"/book/[reference]">) {
  return (
    <div className="mx-auto max-w-2xl px-5 py-12 sm:py-16">
      <Reveal fallback={<div className="card h-[36rem] skeleton" />}>
        <BookingStatus params={params} />
      </Reveal>
    </div>
  );
}

type PublicBooking = {
  reference: string;
  service_name: string;
  price: number;
  original_price?: number | null;
  discount_amount?: number | null;
  corporate_code?: string | null;
  corporate_company?: string | null;
  customer_name: string;
  start_at: string;
  status: BookingStatus;
  payment_required?: boolean;
  payment_status?: PaymentStatus;
  has_feedback?: boolean;
};

const HEADLINE: Record<BookingStatus, (first: string) => [string, string]> = {
  confirmed: (n) => [`You're booked, ${n}`, "Your reservation is confirmed. We look forward to welcoming you."],
  arrived: (n) => [`Welcome to Elara, ${n}`, "You are checked in at reception. Please relax while we prepare your session."],
  completed: (n) => [`Thank you for visiting, ${n}`, "We hope you left feeling restored."],
  no_show: () => ["We missed you", "Your appointment time has passed. We'd love to see you another day."],
  cancelled: () => ["This booking was cancelled", "The time has been released. You're welcome to book again."],
};

const PAYMENT_HEADING: Partial<Record<PaymentStatus, string>> = {
  none: "Payment not started",
  pending: "Payment is being confirmed",
  failed: "Payment didn't go through",
  expired: "Payment didn't go through",
  refunded: "This payment was refunded",
  anomaly: "We're checking your payment",
};

async function BookingStatus({ params }: Pick<PageProps<"/book/[reference]">, "params">) {
  const { reference } = await params;
  // A returning guest sees a freed slot immediately if their abandoned checkout expired.
  await expireStalePayments();
  const [{ data }, { data: openRequest }, { data: savedImage }, settings] = await Promise.all([
    createPublicClient().rpc("get_public_booking", { p_reference: reference }),
    createPublicClient().rpc("get_open_request", { p_reference: reference }),
    createPublicClient().rpc("get_public_booking_image", { p_reference: reference }),
    getSettings(),
  ]);
  const booking = data as PublicBooking | null;
  if (!booking) notFound();

  const tz = settings.timezone;
  const paymentRequired = Boolean(booking.payment_required);
  const paymentStatus: PaymentStatus = booking.payment_status ?? "none";
  const paymentMessage = paymentStateMessage(paymentStatus, paymentRequired);
  const actionablePayment =
    paymentRequired &&
    booking.status === "confirmed" &&
    ["none", "pending", "failed"].includes(paymentStatus);
  // Change/cancel requests are for visits that are paid or pay-at-spa, never for a held checkout.
  const canRequest =
    booking.status === "confirmed" &&
    new Date(booking.start_at).getTime() > nowMs() &&
    (!paymentRequired || paymentStatus === "paid");
  const messageDetails = {
    spaName: settings.spa_name,
    customerName: booking.customer_name,
    serviceName: booking.service_name,
    when: `${formatDate(booking.start_at, tz)} at ${formatTime(booking.start_at, tz)}`,
    reference: booking.reference,
    address: settings.address,
  };
  const first = booking.customer_name.split(" ")[0];
  const [title, subtitle] = HEADLINE[booking.status](first);
  const end = new Date(new Date(booking.start_at).getTime() + 3_600_000);
  const calendarHref = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(
    `${booking.service_name} at ${settings.spa_name}`,
  )}&dates=${toCalendarDate(booking.start_at)}/${toCalendarDate(end.toISOString())}&details=${encodeURIComponent(
    `Booking reference ${booking.reference}`,
  )}&location=${encodeURIComponent(settings.address)}`;

  return (
    <div className="space-y-6">
      <div className="rise-in card overflow-hidden">
        <div className="relative isolate bg-forest-900 px-8 py-10 text-center text-cream-50">
          <Image
            src={typeof savedImage === "string" && savedImage ? savedImage : serviceImage(booking.service_name)}
            alt=""
            fill
            sizes="42rem"
            className="-z-10 object-cover opacity-25"
          />
          {(booking.status === "confirmed" || booking.status === "arrived") && (
            <span className="pop ring relative mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gold-500 text-gold-300 [animation-delay:250ms]">
              <Check className="h-8 w-8 text-forest-950" strokeWidth={3} aria-hidden="true" />
            </span>
          )}
          <h1 className="font-display text-4xl">{title}</h1>
          <p className="mt-2 text-cream-200/90">{subtitle}</p>
        </div>

        {paymentRequired && PAYMENT_HEADING[paymentStatus] && (
          <div className={`mx-6 mt-6 rounded-xl px-4 py-3 text-sm ring-1 ${PAYMENT_STYLE[paymentStatus]}`}>
            <p className="font-semibold">{PAYMENT_HEADING[paymentStatus]}</p>
            <p className="mt-1">{paymentMessage}</p>
          </div>
        )}

        {booking.status !== "cancelled" && <Timeline status={booking.status} />}

        <dl className="divide-y divide-cream-200 px-8 py-2">
          <Item label="Reference" value={<span className="font-mono text-lg tracking-wider">{booking.reference}</span>} />
          <Item label="Treatment" value={booking.service_name} />
          <Item label="Date" value={formatDate(booking.start_at, tz)} />
          <Item label="Time" value={`${formatTime(booking.start_at, tz)} · 60 minutes`} />
          {booking.corporate_code && Number(booking.discount_amount ?? 0) > 0 && (
            <Item
              label="Corporate discount"
              value={`${booking.corporate_company ? `${booking.corporate_company} (${booking.corporate_code})` : booking.corporate_code} · −${formatPrice(Number(booking.discount_amount), settings.currency)}`}
            />
          )}
          <Item
            label="Price"
            value={`${formatPrice(Number(booking.price), settings.currency)} · ${
              !paymentRequired && paymentStatus === "none"
                ? "pay at the spa"
                : paymentStatus === "paid"
                  ? "paid at booking"
                  : paymentLabel(paymentStatus, paymentRequired).toLowerCase()
            }`}
          />
        </dl>

        {actionablePayment && (
          <PaymentControl
            reference={booking.reference}
            status={paymentStatus}
            showCheck={paymentStatus === "pending"}
          />
        )}

        {!actionablePayment && (booking.status === "confirmed" || booking.status === "arrived") && (
          <div className="grid gap-3 border-t border-cream-200 p-6 sm:grid-cols-2">
            {settings.whatsapp && booking.status === "confirmed" && (
              <a
                href={whatsappHref(settings.whatsapp, spaNoticeMessage(messageDetails))}
                target="_blank"
                rel="noopener noreferrer"
                className="btn bg-[#1f8f4e] text-white hover:bg-[#17703d] sm:col-span-2"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                Send my booking to the spa on WhatsApp
              </a>
            )}
            <a href={calendarHref} target="_blank" rel="noopener noreferrer" className="btn-outline">
              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              Add to calendar
            </a>
            <Link href="/location" className="btn-outline">
              <MapPin className="h-4 w-4" aria-hidden="true" />
              Directions
            </Link>
          </div>
        )}
      </div>

      {booking.status === "completed" && (
        <section className="rise-in card p-8 [animation-delay:150ms]">
          <h2 className="text-center font-display text-3xl text-forest-900">How was your visit?</h2>
          <p className="mt-1 mb-5 text-center text-sm text-stone-600">Tap the stars to rate your treatment.</p>
          {booking.has_feedback ? (
            <p className="text-center text-stone-600">Thank you, we&apos;ve received your feedback.</p>
          ) : (
            <FeedbackForm reference={booking.reference} />
          )}
        </section>
      )}

      <section className="rise-in rounded-2xl bg-cream-100 p-6 [animation-delay:250ms]">
        <h2 className="font-display text-xl text-forest-900">Need to rebook?</h2>
        {openRequest ? (
          <p className="mt-3 rounded-xl bg-white p-4 text-sm text-forest-900">
            We&apos;ve received your request to {openRequest === "cancel" ? "cancel" : "change"} this booking and will
            contact you soon. Your booking stays as it is until then.
          </p>
        ) : canRequest ? (
          <>
            <p className="mt-1 mb-4 text-sm text-stone-600">
              Booked sessions can be rebooked but are not refundable. Send us a request here, or contact us directly.
            </p>
            <RequestForm reference={booking.reference} />
          </>
        ) : (
          <p className="mt-1 text-sm text-stone-600">Contact us and quote your reference. We&apos;re happy to help.</p>
        )}
        <div className="mt-4 flex flex-wrap gap-3">
          {settings.whatsapp && (
            <a
              href={whatsappHref(settings.whatsapp, `Hello Elara, about my booking ${booking.reference}: `)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn bg-[#1f8f4e] text-white hover:bg-[#17703d]"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              WhatsApp us
            </a>
          )}
          {[settings.phone, settings.phone_alt].filter(Boolean).map((phone) => (
            <a key={phone} href={telHref(phone)} className="btn-outline">
              <Phone className="h-4 w-4" aria-hidden="true" />
              {phone}
            </a>
          ))}
        </div>
        <p className="mt-4 text-xs text-stone-500">
          Tip: bookmark this page, or find it any time under{" "}
          <Link href="/my-booking" className="underline">
            My booking
          </Link>
          .
        </p>
      </section>
    </div>
  );
}

function Timeline({ status }: { status: BookingStatus }) {
  const steps = [
    "Booking received",
    "Appointment confirmed",
    status === "no_show" ? "Missed" : status === "arrived" ? "Customer arrived" : "Visit & Session",
  ];
  // 1. Booking received & 2. Appointment confirmed are both reached when status is confirmed
  const reached = status === "confirmed" ? 2 : 3;
  return (
    <ol className="flex items-start justify-between gap-2 border-b border-cream-200 px-6 py-6 sm:px-10">
      {steps.map((label, i) => {
        const done = i < reached;
        const missed = status === "no_show" && i === 2;
        const isCurrentArrival = status === "arrived" && i === 2;
        return (
          <li key={label} className="relative flex flex-1 flex-col items-center text-center">
            {i > 0 && (
              <span aria-hidden="true" className="absolute top-4 right-1/2 h-0.5 w-full overflow-hidden bg-cream-200">
                {done && (
                  <span
                    className="draw block h-full w-full origin-left bg-forest-700"
                    style={{ animationDelay: `${300 + (i - 1) * 450}ms` }}
                  />
                )}
              </span>
            )}
            <span
              style={done ? { animationDelay: `${i * 450}ms` } : undefined}
              className={`relative flex h-8 w-8 items-center justify-center rounded-full text-sm font-medium ${done ? "pop " : ""}${
                missed
                  ? "bg-stone-200 text-stone-600"
                  : isCurrentArrival
                    ? "bg-amber-500 text-amber-950 font-bold ring-4 ring-amber-200"
                    : done
                      ? "bg-forest-700 text-cream-50"
                      : "border-2 border-cream-300 bg-white text-stone-400"
              }`}
            >
              {done && !missed ? <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" /> : i + 1}
            </span>
            <span
              className={`mt-2 text-xs sm:text-sm ${
                isCurrentArrival
                  ? "font-semibold text-amber-800"
                  : done
                    ? "font-medium text-forest-900"
                    : "text-stone-500"
              }`}
            >
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function toCalendarDate(iso: string) {
  return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function Item({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3.5">
      <dt className="text-stone-500">{label}</dt>
      <dd className="text-right text-forest-900">{value}</dd>
    </div>
  );
}
