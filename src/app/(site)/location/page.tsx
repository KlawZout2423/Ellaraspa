import type { Metadata } from "next";
import { Reveal } from "@/components/motion";
import { Car, Clock, Mail, MapPin, MessageCircle, Navigation, Phone } from "lucide-react";
import { getSettings } from "@/lib/data";
import { mapQuery, mapsDirectionsHref, mapsEmbedSrc, telHref, whatsappHref } from "@/lib/contact";
import { formatHour } from "@/lib/time";

export const metadata: Metadata = {
  title: "Location & hours",
  description: "How to find Elara Spa, opening hours and how to reach us.",
};

export default function LocationPage() {
  return (
    <>
      <section className="bg-forest-950 text-cream-50">
        <div className="mx-auto max-w-6xl px-5 py-16 sm:py-20">
          <p className="eyebrow rise-in text-gold-300">Visit us</p>
          <h1 className="rise-in mt-3 font-display text-5xl [animation-delay:120ms] sm:text-6xl">
            Location &amp; hours
          </h1>
        </div>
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

  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-5 py-12 lg:grid-cols-[1fr_22rem]">
      <div className="card overflow-hidden">
        <iframe
          title={`Map showing ${s.spa_name}`}
          src={mapsEmbedSrc(query)}
          className="h-80 w-full border-0 sm:h-[30rem]"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      </div>

      <div className="space-y-4">
        <a href={mapsDirectionsHref(query)} target="_blank" rel="noopener noreferrer" className="btn-primary w-full py-4 text-base">
          <Navigation className="h-5 w-5" aria-hidden="true" />
          Get directions
        </a>
        <div className="grid grid-cols-2 gap-3">
          {s.phone && (
            <a href={telHref(s.phone)} className="btn-outline flex-col gap-1 rounded-2xl py-4">
              <Phone className="h-6 w-6" aria-hidden="true" />
              Call
            </a>
          )}
          {s.whatsapp && (
            <a
              href={whatsappHref(s.whatsapp, "Hello Elara, I need directions to the spa.")}
              target="_blank"
              rel="noopener noreferrer"
              className="btn flex-col gap-1 rounded-2xl border border-[#1f8f4e]/30 py-4 text-[#17703d] hover:bg-[#1f8f4e]/5"
            >
              <MessageCircle className="h-6 w-6" aria-hidden="true" />
              WhatsApp
            </a>
          )}
        </div>

        <dl className="card divide-y divide-cream-200 text-sm">
          <Row icon={MapPin} label="Address">{s.address || "Address coming soon"}</Row>
          <Row icon={Clock} label="Opening hours">
            Every day, {formatHour(s.open_hour)} – {formatHour(s.close_hour)}
            <span className="mt-1 block text-stone-500">Last appointment starts at {formatHour(s.close_hour - 1)}</span>
          </Row>
          {s.phone && (
            <Row icon={Phone} label="Phone">
              <a href={telHref(s.phone)} className="hover:text-gold-600">
                {s.phone}
              </a>
            </Row>
          )}
          {s.email && (
            <Row icon={Mail} label="Email">
              <a href={`mailto:${s.email}`} className="hover:text-gold-600">
                {s.email}
              </a>
            </Row>
          )}
          <Row icon={Car} label="Getting here">
            Free parking is available on site. Please arrive 10 minutes before your appointment.
          </Row>
        </dl>
      </div>
    </div>
  );
}

function Row({
  icon: Icon,
  label,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-4 p-5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-forest-100 text-forest-700">
        <Icon className="h-5 w-5" />
      </span>
      <div>
        <dt className="text-xs font-medium tracking-wide text-stone-500 uppercase">{label}</dt>
        <dd className="mt-1 text-forest-900">{children}</dd>
      </div>
    </div>
  );
}
