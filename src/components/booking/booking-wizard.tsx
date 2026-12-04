"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Image from "next/image";
import { Check, Loader2 } from "lucide-react";
import { createPublicBooking, previewCorporateDiscount, startBookingPayment } from "@/lib/booking-actions";
import { dayOptions, hasFreeTimes } from "@/lib/booking-days";
import { canConfirm, confirmHint, startingStep, usableStep, type Step } from "@/lib/booking-steps";
import { isPlaceholderService } from "@/lib/brand";
import { formatPrice, friendlyError } from "@/lib/format";
import { serviceImage } from "@/lib/service-images";
import { sanitizePhoneInput } from "@/lib/phone";
import { HOUSE_RULES } from "@/lib/terms";
import { addDays, formatDate, formatTime } from "@/lib/time";
import { menuItems } from "@/lib/menu";
import type { CorporateDiscountPreview, Package, Service } from "@/lib/types";
import { DetailSheet, PackageMark } from "@/components/detail-sheet";
import { BookingSide } from "./booking-side";
import { CallCard, HelpPill } from "./call-buttons";
import { TermsDialog } from "./terms-dialog";
import { TreatmentStrip } from "./treatment-strip";
import { useAvailability } from "./use-availability";

type Props = {
  services: Service[];
  timezone: string;
  currency: string;
  today: string;
  maxDaysAhead: number;
  phones: string[];
  /** Special packages, listed after the treatments. Reserved by phone or WhatsApp, never online. */
  packages: Package[];
  whatsapp: string;
  initialServiceId?: string;
};

const STEP_LABELS = ["Treatment", "Day & time", "Details"] as const;
const UNAVAILABLE = friendlyError({ message: "SERVICE_UNAVAILABLE" });

/** The public booking page: three screens, one at a time. */
export function BookingWizard(props: Props) {
  const { services, timezone, currency, today, maxDaysAhead, phones } = props;
  const first = startingStep(props.initialServiceId ?? "", services);

  const [step, setStep] = useState<Step>(first);
  const [serviceId, setServiceId] = useState(first === 2 ? (props.initialServiceId ?? "") : "");
  const [dayMode, setDayMode] = useState<"today" | "other">("today");
  const [autoOpened, setAutoOpened] = useState(false);
  const [autoChecked, setAutoChecked] = useState(false);
  const [date, setDate] = useState(today);
  const { slots, openSlots, loading, error: slotError, startAt, setStartAt, reload } = useAvailability(date);
  const [form, setForm] = useState({ name: "", phone: "", email: "", notes: "" });
  const [corporateInput, setCorporateInput] = useState("");
  const [appliedDiscount, setAppliedDiscount] = useState<CorporateDiscountPreview | null>(null);
  const [discountError, setDiscountError] = useState("");
  const [applyingDiscount, startApplyingDiscount] = useTransition();
  const [agreed, setAgreed] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [paymentReference, setPaymentReference] = useState("");
  const [soon, setSoon] = useState("");
  const [sheetId, setSheetId] = useState<string | null>(null);
  const [submitting, startSubmitting] = useTransition();

  const heading = useRef<HTMLHeadingElement>(null);
  const firstStep = useRef(first);
  const mounted = useRef(false);

  const service = services.find((s) => s.id === serviceId);
  const items = menuItems(services, props.packages, currency);
  const packageItems = items.filter((i) => i.kind === "package");
  const sheetItem = items.find((i) => i.id === sheetId) ?? null;
  const days = dayOptions(today, maxDaysAhead, timezone);
  const short = (d: string) => formatDate(d, timezone, "short").replace(",", "");

  // The first time today's times arrive, if nothing is left, open "Other days" with tomorrow selected.
  if (!autoChecked && date === today && slots !== null) {
    setAutoChecked(true);
    if (!slotError && !hasFreeTimes(slots) && days.length > 0) {
      setDayMode("other");
      setDate(days[0].date);
      setAutoOpened(true);
    }
  }

  // Never show a screen whose treatment or time has gone (a slot filled up, or Back/Forward).
  const shown = usableStep(step, { serviceId, startAt });
  const lostTime = shown !== step && step === 3;

  // Each screen is a history entry, so the phone's Back button steps back one screen.
  useEffect(() => {
    const keep = (booking: Step) => ({ ...window.history.state, booking });
    window.history.replaceState(keep(firstStep.current), "");
    const onPop = (e: PopStateEvent) => {
      const b = e.state?.booking;
      setStep(b === 1 || b === 2 || b === 3 ? b : firstStep.current);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // A new screen gets focus on its heading and starts at the top.
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, [step]);

  function go(next: Step) {
    window.history.pushState({ ...window.history.state, booking: next }, "");
    setStep(next);
  }

  function pickService(s: Service) {
    setNotice("");
    if (isPlaceholderService(s.id)) {
      setSoon(s.name);
      return;
    }
    setSoon("");
    setServiceId(s.id);
    setAppliedDiscount(null);
    setDiscountError("");
    go(2);
  }

  function applyCorporateCode() {
    if (!serviceId) return;
    setDiscountError("");
    startApplyingDiscount(async () => {
      try {
        const res = await previewCorporateDiscount({
          serviceId,
          code: corporateInput,
          phone: form.phone,
        });
        if (!res.ok) {
          setAppliedDiscount(null);
          setDiscountError(res.error);
          return;
        }
        setCorporateInput(res.preview.code);
        setAppliedDiscount(res.preview);
      } catch {
        setDiscountError("Couldn't check that code right now. Please try again.");
      }
    });
  }

  function chooseToday() {
    setDayMode("today");
    setDate(today);
    setAutoOpened(false);
  }

  function chooseOther() {
    if (days.length === 0) return;
    setDayMode("other");
    if (date === today) setDate(days[0].date);
  }

  function chooseDate(d: string) {
    setAutoOpened(false);
    setDate(d);
    setDayMode(d === today ? "today" : "other");
  }

  async function pay(reference: string) {
    let result: Awaited<ReturnType<typeof startBookingPayment>>;
    try {
      result = await startBookingPayment(reference);
    } catch {
      // A crashed action still leaves the booking saved; keep the retry path visible.
      setPaymentReference(reference);
      setNotice(
        `${friendlyError({ message: "PAYMENT_START_FAILED" })} Your booking reference is ${reference}. You can try paying again below.`
      );
      return;
    }
    if (result.ok && result.checkoutUrl) {
      const checkoutUrl = result.checkoutUrl;
      // Back from checkout must not reopen a filled-in form.
      window.history.replaceState({ ...window.history.state, booking: firstStep.current }, "");
      setStep(firstStep.current);
      setForm({ name: "", phone: "", email: "", notes: "" });
      setCorporateInput("");
      setAppliedDiscount(null);
      setDiscountError("");
      setAgreed(false);
      setStartAt("");
      window.location.assign(checkoutUrl);
      return;
    }
    // The slot is held and the reference is saved: retrying must not create a second booking.
    setPaymentReference(reference);
    setNotice(
      `${result.ok ? friendlyError({ message: "PAYMENT_START_FAILED" }) : result.error} Your booking reference is ${reference}. You can try paying again below.`
    );
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (paymentReference) return;
    setNotice("");
    startSubmitting(async () => {
      try {
        const res = await createPublicBooking({
          serviceId,
          startAt,
          ...form,
          corporateCode: appliedDiscount?.code ?? "",
          acceptedTerms: true,
        });
        if (res.ok) {
          await pay(res.reference);
          return;
        }
        setNotice(res.error);
        if (res.error === UNAVAILABLE) {
          go(1);
        } else if (res.slotTaken) {
          reload();
          go(2);
        }
      } catch {
        setNotice("Something went wrong while booking. Please check your connection and try again.");
      }
    });
  }

  const details = { name: form.name, phone: form.phone, agreed };
  const hint = confirmHint(details);
  const dayLabel = date === today ? "Today" : short(date);

  return (
    <div className="lg:grid lg:min-h-[calc(100vh-var(--head))] lg:grid-cols-[minmax(24rem,32vw)_minmax(0,1fr)]">
      <TermsDialog
        open={termsOpen}
        onClose={() => setTermsOpen(false)}
        onAgree={() => {
          setAgreed(true);
          setTermsOpen(false);
        }}
      />
      <BookingSide
        service={shown === 1 ? undefined : service}
        currency={currency}
        day={shown >= 2 && service ? dayLabel : undefined}
        time={shown === 3 && startAt ? formatTime(startAt, timezone) : undefined}
        discountedPrice={shown === 3 && appliedDiscount ? appliedDiscount.final_price : undefined}
        phones={phones}
        onChange={() => go(1)}
      />
      <div className="lg:p-12 xl:p-16">
      <div className="lg:max-w-5xl">
      <p className="sr-only" aria-live="polite">
        Step {shown} of 3: {STEP_LABELS[shown - 1]}
      </p>
      <Progress step={shown} onBack={go} />

      <div key={shown} className="rise-in mt-6 space-y-5">
        {shown === 1 && (
          <>
            <div className="space-y-5 lg:hidden">
              <CallCard phones={phones} />
              {phones.length > 0 && <Divider>or book it yourself</Divider>}
            </div>
            <Heading ref={heading}>
              Choose your <em className="text-gold-600">treatment</em>
            </Heading>
            {notice && <Notice>{notice}</Notice>}
            {items.length === 0 ? (
              <p className="text-sm text-stone-600">No treatments are available right now.</p>
            ) : (
              <div className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0 2xl:grid-cols-3">
                {services.map((s, idx) => (
                  <div key={s.id} className="space-y-2">
                  <button
                    type="button"
                    aria-pressed={s.id === serviceId}
                    aria-haspopup="dialog"
                    onClick={() => setSheetId(s.id)}
                    className="group flex w-full gap-3 rounded-2xl border border-cream-200 bg-white p-3 text-left transition duration-300 ease-soft hover:border-gold-400 hover:shadow-md hover:shadow-forest-900/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 active:scale-[0.98]"
                  >
                    <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl">
                      <Image
                        src={serviceImage(s.name, s.image)}
                        alt=""
                        fill
                        loading={idx < 3 ? "eager" : "lazy"}
                        sizes="4rem"
                        className="object-cover transition duration-700 ease-soft group-hover:scale-110"
                      />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="font-display text-xl leading-tight text-forest-900">{s.name}</span>
                        <span className="shrink-0 text-sm font-medium text-forest-800">
                          {formatPrice(s.price, currency)}
                        </span>
                      </span>
                      <span className="mt-0.5 line-clamp-2 block text-sm text-stone-600">{s.description}</span>
                    </span>
                  </button>
                  {soon === s.name && (
                    <Notice>Online booking for {s.name} opens soon. Please call us and we&apos;ll book it for you.</Notice>
                  )}
                  </div>
                ))}
                {packageItems.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-haspopup="dialog"
                    onClick={() => setSheetId(p.id)}
                    className="group flex w-full gap-3 rounded-2xl border border-gold-300 bg-gold-50/40 p-3 text-left transition duration-300 ease-soft hover:border-gold-500 hover:shadow-md hover:shadow-forest-900/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 active:scale-[0.98]"
                  >
                    <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl">
                      <Image
                        src={p.image}
                        alt=""
                        fill
                        loading="lazy"
                        sizes="4rem"
                        className="object-cover transition duration-700 ease-soft group-hover:scale-110"
                      />
                    </span>
                    <span className="min-w-0 flex-1">
                      <PackageMark />
                      <span className="mt-1 flex items-baseline justify-between gap-3">
                        <span className="font-display text-xl leading-tight text-forest-900">{p.name}</span>
                        <span className="shrink-0 text-sm font-medium text-forest-800">{p.price}</span>
                      </span>
                      {p.kind === "package" && (p.label || p.description) && (
                        <span className="mt-0.5 line-clamp-2 block text-sm text-stone-600">{p.label || p.description}</span>
                      )}
                    </span>
                  </button>
                ))}
              </div>
            )}
            <DetailSheet
              item={sheetItem}
              phone={phones[0] ?? ""}
              whatsapp={props.whatsapp}
              onClose={() => setSheetId(null)}
              onBook={(id) => {
                setSheetId(null);
                const chosen = services.find((x) => x.id === id);
                if (chosen) pickService(chosen);
              }}
            />
          </>
        )}

        {shown === 2 && service && (
          <>
            <div className="lg:hidden">
              <TreatmentStrip service={service} currency={currency} detail="60 minutes" onChange={() => go(1)} />
            </div>
            <Heading ref={heading}>
              When would you <em className="text-gold-600">like</em> to come?
            </Heading>
            {(notice || lostTime) && <Notice>{notice || "That time is no longer free. Please pick another."}</Notice>}
            <div className="grid grid-cols-2 gap-3 lg:max-w-md">
              <DayButton selected={dayMode === "today"} onClick={chooseToday} title="Today" detail={short(today)} />
              <DayButton
                selected={dayMode === "other"}
                onClick={chooseOther}
                title="Other days"
                detail={dayMode === "other" ? `${short(date)} ▴` : "Pick a day ▾"}
              />
            </div>
            {dayMode === "other" && (
              <div className="value-in space-y-3">
                <div className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-2">
                  {days.map((d) => (
                    <button
                      key={d.date}
                      type="button"
                      aria-pressed={d.date === date}
                      onClick={() => chooseDate(d.date)}
                      className={`flex min-h-20 w-20 shrink-0 snap-start flex-col items-center rounded-xl border py-2.5 text-xs transition duration-300 ease-soft active:scale-95 ${
                        d.date === date
                          ? "border-forest-800 bg-forest-800 text-cream-50 shadow-lg shadow-forest-900/20"
                          : "border-cream-200 bg-white text-forest-800 hover:border-gold-400"
                      }`}
                    >
                      <span className="uppercase opacity-80">{d.weekday}</span>
                      <span className="font-display text-2xl leading-tight">{d.day}</span>
                      <span className="opacity-80">{d.month}</span>
                    </button>
                  ))}
                </div>
                <label className="flex items-center gap-3 text-sm text-stone-600">
                  Or pick a date on the calendar
                  <input
                    type="date"
                    className="field w-auto"
                    min={today}
                    max={addDays(today, maxDaysAhead)}
                    value={date}
                    onChange={(e) => e.target.value && chooseDate(e.target.value)}
                  />
                </label>
              </div>
            )}
            <p className="text-sm text-stone-600">
              {autoOpened && date !== today ? "No more times today. " : ""}
              Free times · {formatDate(date, timezone)}
            </p>
            {loading && slots === null ? (
              <div className="grid grid-cols-3 gap-2">
                {Array.from({ length: 9 }, (_, i) => (
                  <div key={i} className="h-11 skeleton rounded-lg" />
                ))}
              </div>
            ) : slotError ? (
              <p className="text-sm text-red-700">{slotError}</p>
            ) : openSlots.length === 0 ? (
              <p className="value-in rounded-xl bg-cream-100 p-4 text-sm text-stone-600">
                No times left on this day. Please try another date.
              </p>
            ) : (
              <div
                key={date}
                className={`stagger grid grid-cols-3 gap-2 lg:grid-cols-5 xl:grid-cols-6 transition-opacity duration-300 ${loading ? "opacity-40" : ""}`}
              >
                {openSlots.map((s, i) => (
                  <button
                    key={s.start}
                    type="button"
                    style={{ "--i": i } as React.CSSProperties}
                    aria-pressed={s.start === startAt}
                    onClick={() => {
                      setStartAt(s.start);
                      go(3);
                    }}
                    className={`min-h-11 rounded-lg border px-2 py-3 text-sm transition duration-300 ease-soft active:scale-95 ${
                      s.start === startAt
                        ? "border-forest-800 bg-forest-800 text-cream-50 shadow-lg shadow-forest-900/20"
                        : "border-cream-200 bg-white text-forest-800 hover:-translate-y-0.5 hover:border-gold-400 hover:shadow-md"
                    }`}
                  >
                    {formatTime(s.start, timezone)}
                  </button>
                ))}
              </div>
            )}
            <div className="lg:hidden">
              <HelpPill phone={phones[0]} />
            </div>
          </>
        )}

        {shown === 3 && service && (
          <form onSubmit={submit} className="space-y-5">
            <div className="lg:hidden">
              <TreatmentStrip
                service={service}
                currency={currency}
                detail={`${dayLabel} · ${formatTime(startAt, timezone)} · 60 min`}
                onChange={() => go(2)}
              />
            </div>
            <Heading ref={heading}>
              Nearly <em className="text-gold-600">done</em>
            </Heading>
            {notice && <Notice>{notice}</Notice>}
            {paymentReference && (
              <div className="rounded-2xl border border-gold-300 bg-cream-50 p-4">
                <p className="text-sm text-forest-900">
                  Booking saved as <strong className="font-semibold">{paymentReference}</strong>. Paying again uses
                  this same booking.
                </p>
                <button
                  type="button"
                  className="btn-primary mt-3 w-full"
                  disabled={submitting}
                  onClick={() => startSubmitting(() => pay(paymentReference))}
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  Pay now
                </button>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="name">
                  Your name
                </label>
                <input
                  id="name"
                  className="field"
                  required
                  autoComplete="name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
                <p className="mt-1 text-xs text-stone-500">First name is fine.</p>
              </div>
              <div>
                <label className="label" htmlFor="phone">
                  Phone number
                </label>
                <input
                  id="phone"
                  className="field"
                  type="tel"
                  inputMode="tel"
                  required
                  autoComplete="tel"
                  placeholder="024 123 4567"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: sanitizePhoneInput(e.target.value) })}
                />
              </div>
            </div>
            <details open={form.email || form.notes ? true : undefined} className="rounded-lg border border-dashed border-cream-300 px-3.5 py-2.5">
              <summary className="min-h-6 cursor-pointer text-sm text-stone-600">Email and notes (optional)</summary>
              <div className="mt-3 space-y-4">
                <div>
                  <label className="label" htmlFor="email">
                    Email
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
                <div>
                  <label className="label" htmlFor="notes">
                    Notes
                  </label>
                  <textarea
                    id="notes"
                    className="field min-h-20"
                    maxLength={500}
                    placeholder="Anything we should know? Allergies, pressure preference…"
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  />
                </div>
              </div>
            </details>

            <section className="rounded-2xl border border-cream-200 bg-white p-4">
              <label className="label" htmlFor="corporate-code">
                Corporate Discount Code (optional)
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  id="corporate-code"
                  className="field font-mono uppercase"
                  placeholder="Enter company code"
                  maxLength={32}
                  value={corporateInput}
                  onChange={(e) => {
                    setCorporateInput(e.target.value.toUpperCase());
                    if (appliedDiscount) setAppliedDiscount(null);
                    if (discountError) setDiscountError("");
                  }}
                />
                <button
                  type="button"
                  className="btn-outline shrink-0"
                  disabled={applyingDiscount || submitting || !corporateInput.trim()}
                  onClick={applyCorporateCode}
                >
                  {applyingDiscount && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  Apply
                </button>
              </div>
              {discountError && (
                <p role="alert" className="mt-2 text-sm text-red-700">
                  {discountError}
                </p>
              )}
              {appliedDiscount && (
                <div className="mt-3 space-y-1.5 rounded-xl bg-forest-50 p-3 text-sm text-forest-900 ring-1 ring-forest-200">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">
                      {appliedDiscount.company_name} ({appliedDiscount.code})
                    </span>
                    <button
                      type="button"
                      className="text-xs text-stone-600 underline hover:text-forest-900"
                      onClick={() => {
                        setCorporateInput("");
                        setAppliedDiscount(null);
                        setDiscountError("");
                      }}
                    >
                      Remove
                    </button>
                  </div>
                  <div className="flex justify-between text-stone-600">
                    <span>Treatment price</span>
                    <span>{formatPrice(appliedDiscount.original_price, currency)}</span>
                  </div>
                  <div className="flex justify-between text-forest-800">
                    <span>Corporate discount</span>
                    <span>−{formatPrice(appliedDiscount.discount_amount, currency)}</span>
                  </div>
                  <div className="flex justify-between border-t border-forest-200 pt-1.5 font-semibold text-forest-950">
                    <span>New total</span>
                    <span>{formatPrice(appliedDiscount.final_price, currency)}</span>
                  </div>
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-gold-300 bg-cream-100 p-4">
              <h2 className="font-display text-2xl text-forest-900">Before you book</h2>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-stone-600">
                {HOUSE_RULES.map((rule) => (
                  <li key={rule}>{rule}</li>
                ))}
              </ul>
              <a
                href="/terms"
                onClick={(e) => {
                  e.preventDefault();
                  setTermsOpen(true);
                }}
                className="mt-3 inline-block min-h-8 text-sm text-gold-600 underline"
              >
                Read the full Terms &amp; Conditions
              </a>
            </section>

            <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm text-forest-900">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-forest-800"
              />
              I have read and agree to the Terms &amp; Conditions
            </label>

            <div>
              <button
                type="submit"
                className="btn-primary w-full"
                disabled={!canConfirm(details) || submitting || !!paymentReference}
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {submitting ? "Booking…" : "Confirm & pay"}
              </button>
              {hint && <p className="mt-2 text-center text-xs text-stone-500">{hint}</p>}
              <p className="mt-3 text-center text-xs text-stone-500">
                You&apos;ll be taken to Hubtel to pay the full price securely.
              </p>
            </div>
            <div className="lg:hidden">
              <HelpPill phone={phones[0]} />
            </div>
          </form>
        )}
      </div>
      </div>
      </div>
    </div>
  );
}

function Progress({ step, onBack }: { step: Step; onBack: (s: Step) => void }) {
  return (
    <ol className="flex gap-2" aria-label="Booking steps">
      {STEP_LABELS.map((label, i) => {
        const n = (i + 1) as Step;
        const base = "block w-full border-t-[3px] pt-1.5 text-left text-xs tracking-wider uppercase";
        return (
          <li key={label} className="flex-1">
            {n < step ? (
              <button type="button" onClick={() => onBack(n)} className={`${base} min-h-8 border-forest-800 text-forest-800`}>
                <Check className="mr-1 inline h-3 w-3" strokeWidth={3} aria-hidden="true" />
                {label}
              </button>
            ) : (
              <span
                aria-current={n === step ? "step" : undefined}
                className={`${base} ${n === step ? "border-gold-500 font-medium text-forest-900" : "border-cream-300 text-stone-500"}`}
              >
                {n} {label}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function Heading({ ref, children }: { ref: React.Ref<HTMLHeadingElement>; children: React.ReactNode }) {
  return (
    <h1 ref={ref} tabIndex={-1} className="font-display text-4xl leading-tight font-light text-forest-900 outline-none sm:text-5xl lg:text-6xl">
      {children}
    </h1>
  );
}

function Divider({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 text-xs tracking-[0.18em] text-stone-500 uppercase">
      <span className="h-px flex-1 bg-cream-300" />
      {children}
      <span className="h-px flex-1 bg-cream-300" />
    </div>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="value-in rounded-lg bg-red-50 p-3 text-sm text-red-700">
      {children}
    </p>
  );
}

function DayButton({
  selected,
  onClick,
  title,
  detail,
}: {
  selected: boolean;
  onClick: () => void;
  title: string;
  detail: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`flex min-h-16 flex-col items-center justify-center rounded-xl border px-2 py-2.5 transition duration-300 ease-soft active:scale-95 ${
        selected
          ? "border-forest-800 bg-forest-800 text-cream-50 shadow-lg shadow-forest-900/20"
          : "border-cream-200 bg-white text-forest-800 hover:border-gold-400"
      }`}
    >
      <span className="font-display text-2xl leading-tight">{title}</span>
      <span className="text-xs opacity-80">{detail}</span>
    </button>
  );
}
