import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Reveal } from "@/components/motion";
import { BRAND } from "@/lib/brand";
import { getActiveServices, getSettings } from "@/lib/data";

export const metadata: Metadata = {
  title: "About us",
  description: `${BRAND.promise}. Massage therapy, facial treatments, body treatments, nail care, wellness and relaxation.`,
};

export default function AboutPage() {
  return (
    <>
      <section className="mx-auto max-w-6xl px-5 pt-14 pb-12 sm:pt-20 sm:pb-16">
        <p className="eyebrow rise-in">About us</p>
        <h1 className="rise-in mt-4 max-w-4xl font-display text-6xl leading-[1.02] font-light text-forest-800 [animation-delay:120ms] sm:text-8xl">
          Your <em className="text-gold-600">well-being</em> is our priority
        </h1>
        <p className="rise-in mt-6 font-display text-2xl text-stone-600 italic [animation-delay:240ms] sm:text-3xl">
          Relax · Rejuvenate · Restore.
        </p>
      </section>

      <section aria-label="Inside Elara" className="mx-auto grid max-w-6xl grid-cols-2 items-end gap-3 px-5 pb-16 sm:gap-6 sm:pb-24 md:grid-cols-[1fr_1.45fr_1fr]">
        <div className="reveal arch relative aspect-[3/4.3] overflow-hidden">
          <Image src="/images/candles-towels.jpg" alt="Lit candles beside rolled towels" fill sizes="(min-width: 768px) 26vw, 45vw" className="object-cover" />
        </div>
        <div className="reveal relative col-span-2 row-start-1 aspect-[614/450] overflow-hidden rounded md:col-span-1 md:row-start-auto" style={{ "--i": 1 } as React.CSSProperties}>
          <Image src="/images/client-smile.jpg" alt="A client relaxing with massage stones and warm towels" fill sizes="(min-width: 768px) 38vw, 90vw" className="object-cover object-[30%_50%]" />
        </div>
        <div className="reveal relative aspect-square overflow-hidden rounded-full" style={{ "--i": 2 } as React.CSSProperties}>
          <Image src="/images/back-massage.jpg" alt="A client receiving a back massage" fill sizes="(min-width: 768px) 26vw, 45vw" className="object-cover" />
        </div>
      </section>

      <Reveal fallback={null}>
        <Story />
      </Reveal>

      <section className="mx-auto max-w-6xl px-5 pb-20 sm:pb-28">
        <p className="eyebrow mb-6">Our services</p>
        <Reveal fallback={<div className="h-96 skeleton rounded-2xl" />}>
          <Services />
        </Reveal>
      </section>

      <section className="bg-forest-800 px-5 py-16 text-center text-cream-50 sm:py-24">
        <p className="mx-auto max-w-3xl font-display text-4xl leading-tight font-light sm:text-6xl">
          Relax · <em className="text-gold-300">Rejuvenate</em> · Restore.
        </p>
        <Link href="/book" className="btn-lux-light mt-8">
          Book your first visit
        </Link>
      </section>
    </>
  );
}

/** Only shown once the owner has written one in Settings. */
async function Story() {
  const s = await getSettings();
  if (!s.about) return null;
  return (
    <section className="mx-auto max-w-3xl px-5 pb-16 sm:pb-24">
      <p className="eyebrow">Our story</p>
      <p className="mt-4 font-display text-2xl leading-relaxed whitespace-pre-line text-forest-900 sm:text-3xl">{s.about}</p>
    </section>
  );
}

async function Services() {
  const services = await getActiveServices();
  return (
    <ul className="border-b border-gold-500/30">
      {services.map((s) => (
        <li key={s.id}>
          <Link href={`/book?service=${s.id}`} className="group flex items-center justify-between gap-4 border-t border-gold-500/30 py-5 sm:py-7">
            <span>
              <span className="block font-display text-4xl leading-tight font-light text-forest-800 transition-transform duration-500 ease-soft group-hover:translate-x-3 sm:text-6xl">
                {s.name}
              </span>
              <span className="mt-1 block text-sm text-stone-600 sm:text-base">{s.description}</span>
            </span>
            <span aria-hidden="true" className="font-display text-3xl text-gold-600 transition-transform duration-500 ease-soft group-hover:translate-x-1">
              →
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
