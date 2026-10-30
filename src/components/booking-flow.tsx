"use client";

import { useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { Check, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  createPublicBooking,
  createStaffBooking,
  getAvailability,
} from "@/lib/booking-actions";
import { formatPrice } from "@/lib/format";
import { serviceImage } from "@/lib/service-images";
import { addDays, formatDate, formatTime } from "@/lib/time";
import type { Service, Slot } from "@/lib/types";

type Props = {
  mode: "public" | "staff";
  services: Service[];
  timezone: string;
  currency: string;
  today: string;
  maxDaysAhead: number;
  initialServiceId?: string;
  initialDate?: string;
  initialStart?: string;
};

export function BookingFlow(props: Props) {
  const { mode, services, timezone, currency, today, maxDaysAhead } = props;
  const router = useRouter();

  const [serviceId, setServiceId] = useState(
    services.some((s) => s.id === props.initialServiceId) ? props.initialServiceId! : "",
  );
  const [date, setDate] = useState(props.initialDate ?? today);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [slotError, setSlotError] = useState("");
  const [startAt, setStartAt] = useState(props.initialStart ?? "");
  const [loadingSlots, startLoadingSlots] = useTransition();
  const [submitting, startSubmitting] = useTransition();
  const [error, setError] = useState("");
  const [form, setForm] = useState({ name: "", phone: "", email: "", notes: "" });
  const requestId = useRef(0);

  const service = services.find((s) => s.id === serviceId);
  const lastDate = addDays(today, maxDaysAhead);
  const quickDates = Array.from({ length: 14 }, (_, i) => addDays(today, i));

  // Reloads the times for a date, keeping the chosen time only if it is still free.
  function loadSlots(forDate: string) {
    const id = ++requestId.current;
    startLoadingSlots(async () => {
      const res = await getAvailability(forDate);
      if (id !== requestId.current) return;
      if (res.ok) {
        showSlots(res.slots);
      } else {
        setSlots([]);
        setSlotError(res.error);
      }
    });
  }

  function showSlots(found: Slot[]) {
    const now = Date.now();
    const futureSlots = found.filter((s) => new Date(s.start).getTime() > now);
    setSlots(futureSlots);
    setSlotError("");
    setStartAt((current) =>
      futureSlots.some((s) => s.start === current && s.remaining > 0) ? current : "",
    );
  }

  const loadForDate = useEffectEvent(loadSlots);

  // Quietly drops hours that pass or fill up while the page is open.
  const refreshQuietly = useEffectEvent((forDate: string) => {
    if (document.hidden) return;
    const id = requestId.current;
    getAvailability(forDate)
      .then((res) => {
        if (res.ok && id === requestId.current) showSlots(res.slots);
      })
      .catch(() => {});
  });

  useEffect(() => {
    loadForDate(date);
    const timer = setInterval(() => refreshQuietly(date), 60_000);
    return () => clearInterval(timer);
  }, [date]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    startSubmitting(async () => {
      const input = { serviceId, startAt, ...form };
      const res = mode === "staff" ? await createStaffBooking(input) : await createPublicBooking(input);
      if (res.ok) {
        router.push(mode === "staff" ? `/dashboard/bookings/${res.id}` : `/book/${res.reference}`);
        return;
      }
      setError(res.error);
      if (res.slotTaken) loadSlots(date);
    });
  }

  // Guide people to the next step on small screens.
  function goTo(step: string) {
    requestAnimationFrame(() => {
      const el = document.getElementById(step);
      if (!el || el.getBoundingClientRect().top < window.innerHeight * 0.6) return;
      const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
    });
  }

  const openSlots = (slots ?? []).filter((s) => s.remaining > 0);
  const ready = service && startAt && form.name.trim() && form.phone.trim();

  return (
    <form onSubmit={submit} className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <div className="min-w-0 space-y-10">
        <Step n={1} done={!!service} title={mode === "staff" ? "Treatment" : "Choose your treatment"}>
          {services.length === 0 ? (
            <p className="text-sm text-stone-600">No treatments are available right now.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {services.map((s, idx) => (
                <label
                  key={s.id}
                  className={`group relative flex cursor-pointer gap-4 rounded-2xl border p-3 transition duration-300 ease-soft active:scale-[0.98] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-gold-400 ${
                    s.id === serviceId
                      ? "border-forest-700 bg-forest-50 ring-1 ring-forest-700"
                      : "border-cream-200 bg-white hover:border-gold-400 hover:shadow-md hover:shadow-forest-900/5"
                  }`}
                >
                  <input
                    type="radio"
                    name="service"
                    value={s.id}
                    checked={s.id === serviceId}
                    onChange={() => {
                      setServiceId(s.id);
                      goTo("step-2");
                    }}
                    className="sr-only"
                  />
                  {mode === "public" && (
                    <span className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl">
                      <Image
                        src={serviceImage(s.name)}
                        alt=""
                        fill
                        loading={idx < 2 ? "eager" : "lazy"}
                        sizes="6rem"
                        className="object-cover transition duration-700 ease-soft group-hover:scale-110"
                      />
                    </span>
                  )}
                  <span className="flex min-w-0 flex-1 flex-col py-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="font-display text-xl leading-tight text-forest-900">{s.name}</span>
                      <span className="shrink-0 text-sm font-medium text-forest-800">
                        {formatPrice(s.price, currency)}
                      </span>
                    </span>
                    {mode === "public" && (
                      <span className="mt-1 line-clamp-2 text-sm text-stone-600">{s.description}</span>
                    )}
                    <span className="mt-auto pt-1 text-xs text-stone-500">60 minutes</span>
                  </span>
                  {s.id === serviceId && (
                    <span
                      aria-hidden="true"
                      className="pop absolute -top-2 -right-2 flex h-7 w-7 items-center justify-center rounded-full bg-forest-800 text-cream-50 shadow-md"
                    >
                      <Check className="h-4 w-4" strokeWidth={3} />
                    </span>
                  )}
                </label>
              ))}
            </div>
          )}
        </Step>

        <Step n={2} done={!!startAt} title="Pick a date">
          <div className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-2">
            {quickDates.map((d) => {
              const [weekday, day, month] = formatDate(d, timezone, "short").replace(",", "").split(" ");
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDate(d)}
                  aria-pressed={d === date}
                  className={`flex w-16 shrink-0 snap-start flex-col items-center rounded-xl border py-2.5 text-xs transition duration-300 ease-soft active:scale-95 ${
                    d === date
                      ? "-translate-y-0.5 border-forest-800 bg-forest-800 text-cream-50 shadow-lg shadow-forest-900/20"
                      : "border-cream-200 bg-white text-forest-800 hover:-translate-y-0.5 hover:border-gold-400"
                  }`}
                >
                  <span className="uppercase opacity-80">{d === today ? "Today" : weekday}</span>
                  <span className="font-display text-2xl leading-tight">{day}</span>
                  <span className="opacity-80">{month}</span>
                </button>
              );
            })}
          </div>
          <label className="mt-3 flex items-center gap-3 text-sm text-stone-600">
            Another date
            <input
              type="date"
              className="field w-auto"
              min={today}
              max={lastDate}
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
            />
          </label>
        </Step>

        <Step n={3} done={!!startAt} title="Choose a time">
          <p className="mb-3 text-sm text-stone-600">{formatDate(date, timezone)}</p>
          {loadingSlots && slots === null ? (
            <SlotSkeleton />
          ) : slotError ? (
            <p className="text-sm text-red-700">{slotError}</p>
          ) : openSlots.length === 0 ? (
            <p className="value-in rounded-xl bg-cream-100 p-4 text-sm text-stone-600">
              No times left on this day. Please try another date.
            </p>
          ) : (
            <div
              key={date}
              className={`stagger grid grid-cols-3 gap-2 transition-opacity duration-300 sm:grid-cols-4 md:grid-cols-5 ${loadingSlots ? "opacity-40" : ""}`}
            >
              {openSlots.map((s, i) => (
                <button
                  key={s.start}
                  type="button"
                  style={{ "--i": i } as React.CSSProperties}
                  onClick={() => {
                    setStartAt(s.start);
                    goTo("step-4");
                  }}
                  aria-pressed={s.start === startAt}
                  className={`rounded-lg border px-2 py-3 text-sm transition duration-300 ease-soft active:scale-95 ${
                    s.start === startAt
                      ? "border-forest-800 bg-forest-800 text-cream-50 shadow-lg shadow-forest-900/20"
                      : "border-cream-200 bg-white text-forest-800 hover:-translate-y-0.5 hover:border-gold-400 hover:shadow-md"
                  }`}
                >
                  <span className={s.start === startAt ? "pop inline-block" : "inline-block"}>
                    {formatTime(s.start, timezone)}
                  </span>
                  {mode === "staff" && (
                    <span className="block text-[10px] opacity-70">{s.remaining} free</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </Step>

        <Step
          n={4}
          done={form.name.trim().length >= 2 && form.phone.replace(/\D/g, "").length >= 7}
          title={mode === "staff" ? "Customer details" : "Your details"}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="name">
                Full name
              </label>
              <input
                id="name"
                className="field"
                required
                autoComplete="name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div>
              <label className="label" htmlFor="phone">
                Phone number
              </label>
              <input
                id="phone"
                className="field"
                type="tel"
                required
                autoComplete="tel"
                placeholder="024 123 4567"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="email">
                Email <span className="normal-case text-stone-400">(optional)</span>
              </label>
              <input
                id="email"
                className="field"
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="notes">
                Notes <span className="normal-case text-stone-400">(optional)</span>
              </label>
              <textarea
                id="notes"
                className="field min-h-20"
                maxLength={500}
                placeholder={mode === "staff" ? "Preferences, allergies…" : "Anything we should know? Allergies, pressure preference…"}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>
          </div>
        </Step>
      </div>

      <aside className="card sticky top-24 overflow-hidden">
        {service && mode === "public" && (
          <div key={service.id} className="value-in relative h-32 overflow-hidden">
            <Image src={serviceImage(service.name)} alt="" fill sizes="20rem" className="zoom-in object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-white to-transparent" />
          </div>
        )}
        <div className="p-6">
        <p className="eyebrow">Your booking</p>
        <dl className="mt-4 space-y-3 text-sm">
          <Row label="Treatment" value={service?.name} />
          <Row label="Date" value={startAt ? formatDate(startAt, timezone) : undefined} />
          <Row label="Time" value={startAt ? `${formatTime(startAt, timezone)} · 60 min` : undefined} />
          <Row label="Price" value={service ? formatPrice(service.price, currency) : undefined} />
        </dl>
        {mode === "public" && (
          <p className="mt-4 text-xs text-stone-500">
            Payment is taken at the spa after your treatment. By booking you agree to our{" "}
            <Link href="/privacy" className="underline">
              privacy notice
            </Link>
            .
          </p>
        )}
        {error && (
          <p key={error} role="alert" className="value-in mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}
        <button type="submit" className="btn-primary mt-5 w-full" disabled={!ready || submitting}>
          {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {submitting ? "Booking…" : mode === "staff" ? "Create booking" : "Confirm booking"}
        </button>
        </div>
      </aside>
    </form>
  );
}

function Step({
  n,
  title,
  done,
  children,
}: {
  n: number;
  title: string;
  done: boolean;
  children: React.ReactNode;
}) {
  return (
    <section id={`step-${n}`} className="scroll-mt-24">
      <h2 className="mb-4 flex items-center gap-3 font-display text-2xl text-forest-900">
        <span
          className={`flex h-8 w-8 items-center justify-center rounded-full border font-sans text-xs transition-colors duration-500 ${
            done ? "border-forest-700 bg-forest-700 text-cream-50" : "border-gold-500 text-gold-600"
          }`}
        >
          {done ? <Check key="done" className="pop h-4 w-4" strokeWidth={3} aria-label="Done" /> : n}
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Row({ label, value }: { label: string; value?: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-stone-500">{label}</dt>
      <dd key={value ?? "empty"} className={value ? "value-in text-right text-forest-900" : "text-stone-300"}>
        {value ?? "—"}
      </dd>
    </div>
  );
}

function SlotSkeleton() {
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
      {Array.from({ length: 10 }, (_, i) => (
        <div key={i} className="h-11 skeleton rounded-lg" />
      ))}
    </div>
  );
}
