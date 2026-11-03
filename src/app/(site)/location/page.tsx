import type { Metadata } from "next";
import Link from "next/link";
import { MapPin, MessageCircle, Navigation, Signpost } from "lucide-react";
import { Reveal } from "@/components/motion";
import { BRAND } from "@/lib/brand";
import { mapQuery, mapsDirectionsHref, mapsEmbedSrc, whatsappHref } from "@/lib/contact";
import { getSettings } from "@/lib/data";

export const metadata: Metadata = {
  title: "Location",
  description: `Where to find ${BRAND.name} in Mirage, Ho.`,
};

export default function LocationPage() {
  return (
    <>
      <section className="mx-auto max-w-6xl px-5 pt-14 sm:pt-20">
        <p className="eyebrow rise-in">Location</p>
        <h1 className="rise-in mt-3 font-display text-6xl font-light text-forest-800 [animation-delay:120ms] sm:text-8xl">
          Find <em className="text-gold-600">us</em>
        </h1>
      </section>
      <Reveal fallback={<div className="mx-auto my-12 h-[32rem] max-w-6xl skeleton rounded-2xl" />}>
        <Details />
      </Reveal>
    </>
  );
}

async function Details() {
  const s = await getSettings();
  const query = mapQuery(s);

  if (!s.address) {
    return (
      <div className="mx-auto max-w-6xl px-5 py-12 sm:py-16">
        <p className="max-w-prose text-lg text-stone-600">
          Please call us and we&apos;ll guide you to the spa.
        </p>
        <Link href="/contact" className="btn-lux mt-8">
          Contact us
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-6xl items-start gap-10 px-5 py-12 sm:py-16 lg:grid-cols-[1.2fr_1fr] lg:gap-16">
      <div className="card overflow-hidden">
        <iframe
          title={`Map showing ${s.spa_name}`}
          src={mapsEmbedSrc(query)}
          className="h-80 w-full border-0 sm:h-[30rem]"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      </div>

      <div>
        <p className="eyebrow mb-3 flex items-center gap-2">
          <MapPin className="h-4 w-4" aria-hidden="true" />
          Address
        </p>
        <p className="border-b border-gold-500/30 pb-4 font-display text-5xl leading-tight font-light text-forest-800 sm:text-7xl">
          {s.address}
        </p>

        {s.directions && (
          <div className="mt-8 flex gap-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-forest-100 text-forest-700">
              <Signpost className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-medium tracking-wide text-stone-500 uppercase">How to find us</p>
              <p className="mt-1 text-forest-900">{s.directions}</p>
            </div>
          </div>
        )}

        <div className="mt-10 flex flex-wrap gap-3">
          <a href={mapsDirectionsHref(query)} target="_blank" rel="noopener noreferrer" className="btn-lux">
            <Navigation className="h-4 w-4" aria-hidden="true" />
            Get directions
          </a>
          {s.whatsapp && (
            <a
              href={whatsappHref(s.whatsapp, "Hello Elara, I need directions to the spa.")}
              target="_blank"
              rel="noopener noreferrer"
              className="btn border border-[#1f8f4e]/30 text-[#17703d] hover:bg-[#1f8f4e]/5"
            >
              <MessageCircle className="h-5 w-5" aria-hidden="true" />
              Ask on WhatsApp
            </a>
          )}
        </div>
        <p className="mt-6 text-sm text-stone-500">
          Lost on the way?{" "}
          <Link href="/contact" className="text-forest-800 underline decoration-gold-500/50 underline-offset-4 hover:text-gold-600">
            Call us
          </Link>{" "}
          and we&apos;ll guide you in.
        </p>
      </div>
    </div>
  );
}
