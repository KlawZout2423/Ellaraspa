import Image from "next/image";
import Link from "next/link";
import { Reveal } from "@/components/motion";
import { LeafMark } from "@/components/logo";
import { getActiveServices, getSettings } from "@/lib/data";
import { formatMoney } from "@/lib/format";
import { serviceImage } from "@/lib/service-images";
import { formatHour } from "@/lib/time";

const HIGHLIGHTS = ["Massage", "Facials", "Hot stone", "Aromatherapy", "Body rituals"];

const STEPS = [
  {
    n: "I",
    title: "Book in a minute",
    text: "Choose a treatment and one of the times we genuinely have free. No account, no deposit.",
  },
  {
    n: "II",
    title: "Arrive & unwind",
    text: "Come ten minutes early. Warm towels, herbal tea and a quiet room are waiting for you.",
  },
  {
    n: "III",
    title: "Leave restored",
    text: "One unhurried hour with your therapist. Pay at the spa once you're done.",
  },
];

export default function HomePage() {
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden bg-forest-950 text-cream-50">
        <div
          aria-hidden="true"
          className="ambient-glow absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(74,122,91,0.5),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(201,169,110,0.22),transparent_50%)]"
        />
        <LeafMark className="float-gentle pointer-events-none absolute -bottom-28 -right-20 h-[30rem] w-[30rem] text-gold-400/5" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-5 pt-10 pb-16 md:grid-cols-[1.1fr_1fr] md:pt-20 md:pb-28">
          <div>
            <p className="eyebrow rise-in text-gold-300">Day spa &amp; wellness</p>
            <h1 className="rise-in mt-4 font-display text-4xl leading-[1.08] [animation-delay:120ms] sm:text-6xl lg:text-7xl">
              Unhurried care for <em className="text-gold-300">body</em> and mind.
            </h1>
            <p className="rise-in mt-4 max-w-md text-base text-cream-200/85 [animation-delay:240ms] sm:text-lg">
              Massages, facials and body rituals in a calm, private setting. Choose a treatment, pick a
              time, and let us take care of the rest.
            </p>
            <div className="rise-in mt-8 flex flex-col gap-3 [animation-delay:360ms] sm:flex-row sm:flex-wrap">
              <Link href="/book" className="btn-gold w-full text-center sm:w-auto">
                Book an appointment
              </Link>
              <Link
                href="#treatments"
                className="btn border border-cream-50/30 text-center text-cream-50 hover:bg-white/10"
              >
                Explore treatments
              </Link>
            </div>
            <dl className="rise-in mt-10 grid grid-cols-3 gap-2 border-t border-white/10 pt-5 text-center text-sm [animation-delay:480ms] sm:flex sm:gap-10 sm:text-left">
              <div>
                <dt className="text-xs text-cream-300/70 sm:text-sm">Sessions</dt>
                <dd className="mt-1 font-display text-xl text-gold-300 sm:text-2xl">60 min</dd>
              </div>
              <div>
                <dt className="text-xs text-cream-300/70 sm:text-sm">Open</dt>
                <dd className="mt-1 font-display text-xl text-gold-300 sm:text-2xl">Every day</dd>
              </div>
              <div>
                <dt className="text-xs text-cream-300/70 sm:text-sm">Booking</dt>
                <dd className="mt-1 font-display text-xl text-gold-300 sm:text-2xl">Online</dd>
              </div>
            </dl>
          </div>

          <div className="relative mx-auto w-full max-w-md">
            <div aria-hidden="true" className="arch absolute -inset-2.5 translate-x-2 translate-y-2 border border-gold-500/50 sm:-inset-3 sm:translate-x-4 sm:translate-y-4" />
            <div className="arch relative aspect-[4/5] overflow-hidden bg-forest-800">
              <Image
                src="/images/hero.jpg"
                alt="A therapist placing warm stones along a client's back"
                fill
                priority
                sizes="(min-width: 768px) 28rem, 90vw"
                className="zoom-in object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-forest-950/40 to-transparent" />
            </div>
            <div className="rise-in absolute -bottom-6 -left-4 [animation-delay:600ms] sm:-left-10">
            <div className="float flex items-center gap-3 rounded-2xl bg-cream-50 px-5 py-4 text-forest-900 shadow-xl shadow-black/20 [animation-delay:1.6s]">
              <LeafMark className="h-8 w-8 text-gold-500" />
              <div>
                <p className="font-display text-lg leading-tight">Your hour of calm</p>
                <p className="text-xs text-stone-500">Book online in under a minute</p>
              </div>
            </div>
            </div>
          </div>
        </div>
      </section>

      {/* Highlights strip */}
      <div className="border-y border-gold-300/40 bg-cream-100 py-3.5 sm:py-5">
        <ul className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-5 gap-y-2 px-5 font-display text-base text-forest-800 sm:gap-x-6 sm:text-xl">
          {HIGHLIGHTS.map((h, i) => (
            <li key={h} className="flex items-center gap-5 sm:gap-6">
              {i > 0 && <span aria-hidden="true" className="h-1.5 w-1.5 rotate-45 bg-gold-500" />}
              {h}
            </li>
          ))}
        </ul>
      </div>

      {/* Intro */}
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-16 sm:gap-14 sm:py-24 md:grid-cols-2">
        <div data-from="left" className="reveal relative h-[22rem] sm:h-[30rem]">
          <div className="absolute top-0 left-0 h-[78%] w-[62%] overflow-hidden rounded-2xl">
            <Image src="/images/candles.jpg" alt="Candles and reed diffuser" fill sizes="(min-width: 768px) 22rem, 60vw" className="object-cover" />
          </div>
          <div className="absolute right-0 bottom-0 h-[62%] w-[52%] overflow-hidden rounded-2xl border-4 border-cream-50 shadow-xl shadow-forest-900/10 sm:border-8">
            <Image src="/images/products.jpg" alt="Natural oils and skincare products" fill sizes="(min-width: 768px) 18rem, 50vw" className="object-cover" />
          </div>
          <LeafMark className="absolute right-6 top-4 h-12 w-12 text-gold-400/60 sm:right-8 sm:top-6 sm:h-16 sm:w-16" />
        </div>
        <div data-from="right" className="reveal" style={{ "--i": 1 } as React.CSSProperties}>
          <p className="eyebrow">Welcome to Elara</p>
          <h2 className="mt-3 font-display text-3xl leading-tight text-forest-900 sm:text-5xl">
            A quiet place to <em className="text-gold-600">slow down</em>
          </h2>
          <p className="mt-5 text-stone-600">
            Step out of the rush and into soft light, warm oils and the scent of fresh botanicals. Every
            treatment is a full, unhurried hour, tailored to how you feel on the day.
          </p>
          <ul className="mt-8 space-y-4">
            {[
              ["Skilled therapists", "Trained hands that listen to what your body needs."],
              ["Natural ingredients", "Botanical oils, scrubs and masks chosen for your skin."],
              ["An intimate room", "Just two guests at a time, so it always stays quiet and calm."],
            ].map(([title, text], i) => (
              <li key={title} className="reveal flex gap-4" style={{ "--i": i + 2 } as React.CSSProperties}>
                <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-forest-100 text-forest-700">
                  <LeafMark className="h-4 w-4" />
                </span>
                <span>
                  <span className="block font-medium text-forest-900">{title}</span>
                  <span className="text-sm text-stone-600">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Treatments */}
      <section id="treatments" className="scroll-mt-20 bg-cream-100/60 py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-5">
          <div className="reveal flex flex-wrap items-end justify-between gap-4 sm:gap-6">
            <div className="max-w-xl">
              <p className="eyebrow">Treatments</p>
              <h2 className="mt-2 font-display text-3xl text-forest-900 sm:text-5xl">
                Choose your ritual
              </h2>
            </div>
            <Link href="/book" className="btn-outline hidden sm:inline-flex">
              See available times
            </Link>
          </div>
          <Reveal fallback={<ServicesSkeleton />}>
            <ServicesGrid />
          </Reveal>
        </div>
      </section>

      {/* Ambience band */}
      <section className="relative isolate overflow-hidden">
        <Image src="/images/ambience.jpg" alt="" fill sizes="100vw" className="-z-10 object-cover" />
        <div className="absolute inset-0 -z-10 bg-forest-950/65" />
        <div data-from="scale" className="reveal mx-auto max-w-3xl px-5 py-20 text-center text-cream-50 sm:py-36">
          <LeafMark className="mx-auto h-8 w-8 text-gold-300 sm:h-10 sm:w-10" />
          <p className="mt-5 font-display text-2xl leading-relaxed italic sm:mt-6 sm:text-4xl sm:leading-tight md:text-5xl">
            &ldquo;Leave the noise at the door. In here, the only thing on the schedule is you.&rdquo;
          </p>
          <Link href="/book" className="btn-gold mt-8 inline-flex sm:mt-10">
            Reserve your hour
          </Link>
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-6xl px-5 py-16 sm:py-24">
        <div className="reveal mx-auto max-w-xl text-center">
          <p className="eyebrow">Your visit</p>
          <h2 className="mt-2 font-display text-3xl text-forest-900 sm:text-5xl">Simple from start to finish</h2>
        </div>
        <ol className="mt-10 grid gap-5 sm:mt-14 sm:gap-6 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li
              key={s.n}
              className="reveal card card-hover-lift border-t-2 border-t-gold-400 p-6 sm:p-8"
              style={{ "--i": i } as React.CSSProperties}
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-forest-800 font-display text-lg text-gold-300 transition-transform duration-300 group-hover:scale-110 sm:h-12 sm:w-12 sm:text-xl">
                {s.n}
              </span>
              <h3 className="mt-4 font-display text-xl text-forest-900 sm:mt-5 sm:text-2xl">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-stone-600">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Visit */}
      <section id="visit" className="scroll-mt-20 px-5 pb-20 sm:pb-24">
        <div className="reveal relative mx-auto grid max-w-6xl overflow-hidden rounded-3xl bg-forest-900 text-cream-50 md:grid-cols-[1.2fr_1fr]">
          <div className="p-6 sm:p-10 md:p-14">
            <p className="eyebrow text-gold-300">Plan your visit</p>
            <h2 className="mt-2 font-display text-3xl sm:mt-3 sm:text-5xl">We&apos;re ready when you are</h2>
            <p className="mt-3 max-w-md text-sm text-cream-200/80 sm:mt-4 sm:text-base">
              Need to change or cancel? Just call us with your booking reference and we&apos;ll sort it out.
            </p>
            <Reveal fallback={<div className="mt-8 h-24" />}>
              <VisitDetails />
            </Reveal>
            <Link href="/book" className="btn-gold mt-8 w-full text-center sm:mt-10 sm:w-auto">
              Book an appointment
            </Link>
          </div>
          <div className="relative min-h-56 sm:min-h-64">
            <Image src="/images/default.jpg" alt="Folded towels, a candle and fresh tulips" fill sizes="(min-width: 768px) 40vw, 100vw" className="object-cover" />
            <div className="absolute inset-0 bg-gradient-to-r from-forest-900 via-forest-900/20 to-transparent md:via-transparent" />
          </div>
        </div>
      </section>
    </>
  );
}

async function ServicesGrid() {
  const [services, settings] = await Promise.all([getActiveServices(), getSettings()]);
  if (services.length === 0) {
    return <p className="mt-10 text-stone-600">Our treatment menu is being updated. Please check back soon.</p>;
  }
  return (
    <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {services.map((s, i) => (
        <div key={s.id} className="reveal flex" style={{ "--i": i % 3 } as React.CSSProperties}>
        <Link
          href={`/book?service=${s.id}`}
          className="group card card-hover-lift flex flex-1 flex-col overflow-hidden"
        >
          <div className="relative aspect-[16/10] overflow-hidden sm:aspect-[4/3]">
            <Image
              src={serviceImage(s.name)}
              alt=""
              fill
              sizes="(min-width: 1024px) 22rem, (min-width: 640px) 45vw, 90vw"
              className="object-cover transition duration-1000 ease-soft group-hover:scale-110"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-forest-950/30 to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
            <span className="absolute top-4 right-4 rounded-full bg-cream-50/95 px-3 py-1 text-sm font-medium text-forest-900 shadow">
              {formatMoney(s.price, settings.currency)}
            </span>
          </div>
          <div className="flex flex-1 flex-col p-6">
            <p className="text-xs tracking-widest text-gold-600 uppercase">60 minutes</p>
            <h3 className="mt-1 font-display text-2xl text-forest-900">{s.name}</h3>
            <p className="mt-2 flex-1 text-sm leading-relaxed text-stone-600">{s.description}</p>
            <span className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-forest-800">
              Book this treatment
              <span aria-hidden="true" className="transition group-hover:translate-x-1">
                →
              </span>
            </span>
          </div>
        </Link>
        </div>
      ))}
    </div>
  );
}

function ServicesSkeleton() {
  return (
    <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="card h-80 skeleton sm:h-96" />
      ))}
    </div>
  );
}

async function VisitDetails() {
  const s = await getSettings();
  return (
    <dl className="mt-8 grid gap-6 text-sm sm:grid-cols-2">
      <div>
        <dt className="text-xs tracking-widest text-gold-300 uppercase">Opening hours</dt>
        <dd className="mt-1 text-cream-100">
          Every day, {formatHour(s.open_hour)} – {formatHour(s.close_hour)}
        </dd>
      </div>
      {s.phone && (
        <div>
          <dt className="text-xs tracking-widest text-gold-300 uppercase">Call us</dt>
          <dd className="mt-1">
            <a href={`tel:${s.phone.replace(/\s/g, "")}`} className="text-cream-100 hover:text-gold-300">
              {s.phone}
            </a>
          </dd>
        </div>
      )}
      {s.address && (
        <div className="sm:col-span-2">
          <dt className="text-xs tracking-widest text-gold-300 uppercase">Find us</dt>
          <dd className="mt-1 text-cream-100">{s.address}</dd>
        </div>
      )}
    </dl>
  );
}
