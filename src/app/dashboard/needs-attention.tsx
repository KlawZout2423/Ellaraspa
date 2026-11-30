import Link from "next/link";
import { needsConfirmation, needsReminder } from "@/lib/attention";
import { whatsappHref } from "@/lib/contact";
import { bookingLink, confirmationMessage, reminderMessage } from "@/lib/messages";
import { siteUrl } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import { addDays, dayRange, formatDate, formatTime, nowMs, todayIn } from "@/lib/time";
import type { Booking, BookingRequest, Settings } from "@/lib/types";
import { MarkSeenButton, RequestActions, WhatsAppButton } from "./follow-up";

type RequestRow = BookingRequest & {
  bookings: Pick<Booking, "id" | "customer_name" | "start_at"> | null;
};

/** What reception should deal with today. Stays out of the way when there is nothing to do. */
export async function NeedsAttention({ settings }: { settings: Settings }) {
  const tz = settings.timezone;
  const supabase = await createClient();
  const now = nowMs();

  const [{ data: requestRows }, { data: bookingRows }] = await Promise.all([
    supabase
      .from("booking_requests")
      .select("*, bookings(id, customer_name, start_at)")
      .eq("status", "open")
      .order("created_at"),
    supabase
      .from("bookings")
      .select("*")
      .eq("status", "confirmed")
      .gte("start_at", new Date(now).toISOString())
      .order("start_at")
      .limit(200),
  ]);

  const requests = (requestRows ?? []) as RequestRow[];
  const bookings = (bookingRows ?? []) as Booking[];
  const fresh = needsConfirmation(bookings, now);
  const freshIds = new Set(fresh.map((b) => b.id));
  const reminders = needsReminder(bookings, dayRange(addDays(todayIn(tz), 1), tz)).filter((b) => !freshIds.has(b.id));
  if (requests.length === 0 && fresh.length === 0 && reminders.length === 0) return null;

  const when = (iso: string) => `${formatDate(iso, tz, "short")} at ${formatTime(iso, tz)}`;
  const details = (b: Booking) => ({
    spaName: settings.spa_name,
    customerName: b.customer_name,
    serviceName: b.service_name,
    when: `${formatDate(b.start_at, tz)} at ${formatTime(b.start_at, tz)}`,
    reference: b.reference,
    address: settings.address,
    link: bookingLink(siteUrl(), b.reference),
    paid: b.payment_status === "paid",
  });

  return (
    <section className="card border-l-4 border-l-gold-500 p-5 sm:p-6" aria-label="Needs attention">
      <h2 className="font-display text-2xl text-forest-900">Needs attention</h2>
      <div className="mt-3 space-y-5">
        {requests.length > 0 && (
          <Group title="Guest requests">
            {requests.map((r) => (
              <Row key={r.id}>
                <Who
                  id={r.booking_id}
                  name={r.bookings?.customer_name ?? "Guest"}
                  detail={`Asks to ${r.kind === "cancel" ? "cancel" : "change the time"}${
                    r.bookings ? ` · ${when(r.bookings.start_at)}` : ""
                  }`}
                  note={r.message}
                />
                <RequestActions requestId={r.id} bookingId={r.booking_id} kind={r.kind} />
              </Row>
            ))}
          </Group>
        )}
        {fresh.length > 0 && (
          <Group title="New online bookings">
            {fresh.map((b) => (
              <Row key={b.id}>
                <Who id={b.id} name={b.customer_name} detail={`${b.service_name} · ${when(b.start_at)}`} />
                <div className="flex flex-wrap gap-2">
                  <WhatsAppButton
                    bookingId={b.id}
                    field="acknowledged_at"
                    href={whatsappHref(b.customer_phone, confirmationMessage(details(b)))}
                  >
                    Send confirmation
                  </WhatsAppButton>
                  <MarkSeenButton bookingId={b.id} />
                </div>
              </Row>
            ))}
          </Group>
        )}
        {reminders.length > 0 && (
          <Group title="Remind for tomorrow">
            {reminders.map((b) => (
              <Row key={b.id}>
                <Who id={b.id} name={b.customer_name} detail={`${b.service_name} · ${formatTime(b.start_at, tz)}`} />
                <WhatsAppButton
                  bookingId={b.id}
                  field="reminded_at"
                  href={whatsappHref(b.customer_phone, reminderMessage(details(b)))}
                >
                  Send reminder
                </WhatsAppButton>
              </Row>
            ))}
          </Group>
        )}
      </div>
    </section>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="text-[11px] font-semibold tracking-wider text-stone-600 uppercase">{title}</h3>
      <ul className="mt-1 divide-y divide-cream-200">{children}</ul>
    </div>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <li className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">{children}</li>;
}

function Who({ id, name, detail, note }: { id: string; name: string; detail: string; note?: string | null }) {
  return (
    <div className="min-w-0">
      <Link href={`/dashboard/bookings/${id}`} className="font-medium text-forest-950 hover:text-gold-600">
        {name}
      </Link>
      <p className="text-sm text-stone-600">{detail}</p>
      {note && <p className="mt-1 text-sm whitespace-pre-line text-forest-900">&ldquo;{note}&rdquo;</p>}
    </div>
  );
}
