import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Reveal } from "@/components/motion";
import { HandHeart, Leaf, ShieldCheck } from "lucide-react";
import { getSettings } from "@/lib/data";

export const metadata: Metadata = {
  title: "About us",
  description: "The story behind Elara Spa and what we believe in.",
};

const VALUES = [
  {
    icon: HandHeart,
    title: "Care that listens",
    text: "Every treatment starts with a short conversation about how you feel, so the hour is shaped around you.",
  },
  {
    icon: Leaf,
    title: "Nature first",
    text: "We choose botanical oils, scrubs and masks that are gentle on your skin and kind to the planet.",
  },
  {
    icon: ShieldCheck,
    title: "Clean & private",
    text: "Fresh linens for every guest, a room cleaned between visits, and never more than two guests at a time.",
  },
];

const DEFAULT_STORY =
  "Elara was born from a simple idea: everyone deserves an hour that belongs only to them. Our therapists combine time-honoured massage techniques with natural botanicals to help you rest, recover and feel like yourself again.";

export default function AboutPage() {
  return (
    <>
      <section className="relative isolate overflow-hidden bg-forest-950 text-cream-50">
        <Image src="/images/products.jpg" alt="" fill priority sizes="100vw" className="-z-10 object-cover opacity-30" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-forest-950 via-forest-950/85 to-forest-950/40" />
        <div className="mx-auto max-w-6xl px-5 py-20 sm:py-28">
          <p className="eyebrow rise-in text-gold-300">About us</p>
          <h1 className="rise-in mt-4 max-w-2xl font-display text-5xl leading-tight [animation-delay:120ms] sm:text-6xl">
            A sanctuary built around <em className="text-gold-300">you</em>
          </h1>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl items-center gap-14 px-5 py-20 md:grid-cols-2">
        <div className="reveal">
          <p className="eyebrow">Our story</p>
          <h2 className="mt-3 font-display text-4xl text-forest-900">Why Elara exists</h2>
          <Reveal fallback={<p className="mt-5 h-24 skeleton rounded" />}>
            <Story />
          </Reveal>
          <Link href="/book" className="btn-primary mt-8">
            Book your first visit
          </Link>
        </div>
        <div className="reveal relative mx-auto w-full max-w-md">
          <div aria-hidden="true" className="arch absolute -inset-2 -translate-x-1 translate-y-3 border border-gold-500/50 sm:-inset-3 sm:-translate-x-4 sm:translate-y-4" />
          <div className="arch relative aspect-[4/5] overflow-hidden">
            <Image src="/images/swedish.jpg" alt="A therapist giving a relaxing back massage" fill sizes="(min-width: 768px) 28rem, 90vw" className="object-cover" />
          </div>
        </div>
      </section>

      <section className="bg-cream-100/70 py-20">
        <div className="mx-auto max-w-6xl px-5">
          <div className="reveal mx-auto max-w-xl text-center">
            <p className="eyebrow">What we believe</p>
            <h2 className="mt-3 font-display text-4xl text-forest-900">Three promises to every guest</h2>
          </div>
          <ul className="mt-12 grid gap-6 md:grid-cols-3">
            {VALUES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="reveal card p-8 text-center">
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-forest-800 text-gold-300">
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </span>
                <h3 className="mt-5 font-display text-2xl text-forest-900">{title}</h3>
                <p className="mt-2 text-stone-600">{text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-20">
        <div className="reveal grid grid-cols-2 gap-4 md:grid-cols-4">
          {["candles", "hot-stone", "facial", "aromatherapy"].map((name, i) => (
            <div key={name} className={`relative overflow-hidden rounded-2xl ${i % 2 ? "mt-8 aspect-[3/4]" : "aspect-[3/4]"}`}>
              <Image src={`/images/${name}.jpg`} alt="" fill sizes="(min-width: 768px) 25vw, 50vw" className="object-cover transition duration-700 hover:scale-105" />
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

async function Story() {
  const s = await getSettings();
  return (
    <p className="mt-5 text-lg leading-relaxed whitespace-pre-line text-stone-600">
      {s.about || DEFAULT_STORY}
    </p>
  );
}
