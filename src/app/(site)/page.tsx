import Image, { getImageProps } from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { CandleRoom } from "@/components/home/candle-room";
import { GoldLine } from "@/components/home/gold-line";
import { PromiseDrift } from "@/components/home/promise-drift";
import { RingStage } from "@/components/home/ring-stage";
import { TreatmentPicker } from "@/components/home/treatment-picker";
import { HomeMenu } from "@/components/home/home-menu";
import { Reveal } from "@/components/motion";
import { SocialLinks } from "@/components/social-links";
import { BRAND, needsOf } from "@/lib/brand";
import { telHref } from "@/lib/contact";
import { getActivePackages, getActiveServices, getSettings } from "@/lib/data";
import { menuItems } from "@/lib/menu";
import { serviceImage } from "@/lib/service-images";

const RING_WORDS = (
  <>
    <span>Relax ·</span>
    <span>Rejuvenate ·</span>
    <span>Restore.</span>
  </>
);

export default function HomePage() {
  return (
    <div className="home">
      <RingStage>
        <h1 className="ring-words" aria-label="Relax, Rejuvenate, Restore.">
          {RING_WORDS}
        </h1>
        <div className="ring-photo">
          <RingPicture />
          <div className="ring-veil" />
          <div className="ring-words is-light" aria-hidden="true">
            {RING_WORDS}
          </div>
          <div className="ring-cta">
            <Link href="/book" className="btn-lux-light">
              Book an appointment
            </Link>
          </div>
        </div>
        <svg className="ring-line" viewBox="0 0 100 100" aria-hidden="true">
          <defs>
            <linearGradient id="ring-gold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#774f12" />
              <stop offset=".5" stopColor="#d9b264" />
              <stop offset="1" stopColor="#956920" />
            </linearGradient>
          </defs>
          <circle
            cx="50"
            cy="50"
            r="49.5"
            fill="none"
            stroke="url(#ring-gold)"
            strokeWidth="1.4"
            vectorEffect="non-scaling-stroke"
            pathLength="100"
            strokeDasharray="86 14"
          />
        </svg>
        <p className="ring-hint eyebrow">Scroll</p>
      </RingStage>

      <div className="journey">
        <GoldLine />
        <PromiseDrift>
          <h2 className="promise-words" aria-label={`${BRAND.promise}.`}>
            <span className="promise-line" style={{ "--dir": -1 } as React.CSSProperties}>
              Your
              <span className="promise-pill">
                <Image src="/images/candle-stones.jpg" alt="" fill loading="eager" sizes="25vw" className="object-cover object-[50%_72%]" />
              </span>
            </span>
            <span className="promise-line is-end" style={{ "--dir": 1 } as React.CSSProperties}>
              <span className="promise-pill">
                <Image src="/images/client-smile.jpg" alt="" fill sizes="25vw" className="object-cover object-[24%_50%]" />
              </span>
              <em>well-being</em>
            </span>
            <span className="promise-line" style={{ "--dir": -1 } as React.CSSProperties}>
              is our
              <span className="promise-pill is-wide">
                <Image src="/images/back-massage.jpg" alt="" fill sizes="33vw" className="object-cover object-[50%_42%]" />
              </span>
            </span>
            <span className="promise-line is-end" style={{ "--dir": 1 } as React.CSSProperties}>
              priority.
            </span>
          </h2>
          <div className="promise-foot">
            <p className="eyebrow">{BRAND.name}</p>
            <Suspense fallback={<Phones numbers={[BRAND.phone, BRAND.phoneAlt]} />}>
              <LivePhones />
            </Suspense>
            <Link href="/book" className="reader-link mt-0 text-xs font-medium tracking-[0.2em] uppercase">
              Book an appointment <span aria-hidden="true">→</span>
            </Link>
          </div>
        </PromiseDrift>

        <section id="treatments" className="scroll-mt-(--head)">
          {/* Packages now sit in this list too, so the menu's Packages link lands here. */}
          <div id="packages" className="scroll-mt-(--head)">
            <Reveal fallback={<div className="mx-(--pad) mt-20 h-[70vh] skeleton rounded-2xl" />}>
              <Treatments />
            </Reveal>
          </div>
        </section>
      </div>

      <Reveal fallback={<div className="mt-20 h-[36rem] bg-forest-800" />}>
        <FindYourTreatment />
      </Reveal>

      <Reveal fallback={<div className="candle-room" />}>
        <Closing />
      </Reveal>
    </div>
  );
}

function RingPicture() {
  const common = {
    alt: "A therapist massaging a client's back in candlelight",
    sizes: "100vw",
    fetchPriority: "high" as const,
  };
  const {
    props: { srcSet: wide },
  } = getImageProps({ ...common, src: "/images/massage-hero.jpg", width: 2400, height: 1600 });
  const {
    props: { srcSet: portrait, alt, ...rest },
  } = getImageProps({ ...common, src: "/images/therapist.jpg", width: 924, height: 1080 });
  return (
    <picture>
      <source media="(min-width: 768px)" srcSet={wide} />
      <source media="(max-width: 767px)" srcSet={portrait} />
      <img alt={alt} {...rest} />
    </picture>
  );
}

function Phones({ numbers }: { numbers: string[] }) {
  return (
    <p className="flex flex-wrap gap-x-8 gap-y-1 text-xs font-medium tracking-[0.2em]">
      {numbers.map((number) => (
        <a key={number} href={telHref(number)} className="transition-colors duration-300 hover:text-gold-600">
          {number}
        </a>
      ))}
    </p>
  );
}

async function LivePhones() {
  const s = await getSettings();
  return <Phones numbers={[s.phone, s.phone_alt].filter(Boolean)} />;
}

async function Treatments() {
  const [services, packages, settings] = await Promise.all([getActiveServices(), getActivePackages(), getSettings()]);
  if (services.length === 0 && packages.length === 0) {
    return <p className="px-(--pad) pt-20 text-stone-600">Our treatment menu is being updated. Please check back soon.</p>;
  }
  return (
    <HomeMenu
      items={menuItems(services, packages, settings.currency)}
      phone={settings.phone}
      whatsapp={settings.whatsapp}
    />
  );
}

async function FindYourTreatment() {
  const services = await getActiveServices();
  if (services.length === 0) return null;
  const needs = services.flatMap((s, service) => {
    const words = needsOf(s.description);
    return (words.length > 0 ? words : [s.name]).map((label) => ({ label, service }));
  });
  return (
    <section className="dome" data-night-start="">
      <p className="eyebrow text-gold-300">Find your treatment</p>
      <h2 className="mx-auto mt-4 mb-8 max-w-[15em] font-display text-5xl leading-[1.04] font-light sm:text-6xl lg:text-7xl xl:text-8xl">
        What does your body <em className="text-gold-300">need</em> today?
      </h2>
      <TreatmentPicker
        needs={needs}
        services={services.map((s) => ({ id: s.id, name: s.name, image: serviceImage(s.name, s.image) }))}
      />
    </section>
  );
}

function CandlePicture() {
  const common = {
    alt: "A therapist smiling during a back massage in a candlelit room",
    sizes: "(min-width: 768px) 64vw, 100vw",
  };
  const {
    props: { srcSet: therapist },
  } = getImageProps({ ...common, src: "/images/therapist.jpg", width: 924, height: 1080 });
  const {
    props: { srcSet: candles, alt, ...rest },
  } = getImageProps({ ...common, src: "/images/candles-towels.jpg", width: 1174, height: 1467 });
  return (
    <picture>
      <source media="(min-width: 768px)" srcSet={therapist} />
      <source media="(max-width: 767px)" srcSet={candles} />
      <img alt={alt} {...rest} />
    </picture>
  );
}

async function Closing() {
  const s = await getSettings();
  return (
    <CandleRoom>
      <div className="candle-shot">
        <CandlePicture />
      </div>
      <div className="candle-dark" />
      <div className="candle-warm" />
      <div className="candle-copy">
        <Image
          src="/brand/logo-full-gold.png"
          alt={BRAND.name}
          width={986}
          height={1073}
          sizes="13rem"
          className="mb-8 hidden h-auto w-40 md:block lg:w-48"
        />
        <p className="eyebrow mb-3 text-gold-300">Call us</p>
        {[s.phone, s.phone_alt].filter(Boolean).map((number) => (
          <a key={number} href={telHref(number)} className="candle-num">
            {number}
          </a>
        ))}
        {s.address && (
          <p className="eyebrow mt-5 text-gold-300">
            <Link href="/location" className="hover:text-cream-50">
              Find us · {s.address}
            </Link>
          </p>
        )}
        <SocialLinks settings={s} className="eyebrow mt-3 text-gold-300" linkClassName="hover:text-cream-50" />
        <Link href="/book" className="btn-lux-glow mt-8">
          Book an appointment
        </Link>
      </div>
    </CandleRoom>
  );
}
