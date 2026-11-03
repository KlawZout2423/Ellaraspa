import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Mail, MapPin, MessageCircle } from "lucide-react";
import { Reveal } from "@/components/motion";
import { SocialLinks } from "@/components/social-links";
import { BRAND } from "@/lib/brand";
import { telHref, whatsappHref } from "@/lib/contact";
import { getSettings } from "@/lib/data";

export const metadata: Metadata = {
  title: "Contact",
  description: `How to reach ${BRAND.name}.`,
};

export default function ContactPage() {
  return (
    <>
      <section className="mx-auto max-w-6xl px-5 pt-14 sm:pt-20">
        <p className="eyebrow rise-in">Contact</p>
        <h1 className="rise-in mt-3 font-display text-6xl font-light text-forest-800 [animation-delay:120ms] sm:text-8xl">
          Talk to <em className="text-gold-600">us</em>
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

  return (
    <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-12 sm:py-16 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
      <div className="arch relative hidden aspect-[3/4] w-full overflow-hidden lg:block">
        <Image
          src="/images/candles-towels.jpg"
          alt="Lit candles beside rolled towels"
          fill
          sizes="(min-width: 1024px) 40vw, 90vw"
          className="object-cover"
        />
      </div>

      <div>
        <p className="eyebrow mb-3">Call us</p>
        {[s.phone, s.phone_alt].filter(Boolean).map((phone) => (
          <a
            key={phone}
            href={telHref(phone)}
            className="block border-b border-gold-500/30 font-display text-5xl leading-tight font-light text-forest-800 transition-colors duration-300 hover:text-gold-600 sm:text-7xl"
          >
            {phone}
          </a>
        ))}

        <div className="mt-8 flex flex-wrap gap-3">
          {s.whatsapp && (
            <a
              href={whatsappHref(s.whatsapp, "Hello Elara, I have a question.")}
              target="_blank"
              rel="noopener noreferrer"
              className="btn border border-[#1f8f4e]/30 text-[#17703d] hover:bg-[#1f8f4e]/5"
            >
              <MessageCircle className="h-5 w-5" aria-hidden="true" />
              Chat on WhatsApp
            </a>
          )}
          <Link href="/book" className="btn-lux">
            Book an appointment
          </Link>
        </div>

        <dl className="mt-10 space-y-5 text-sm">
          {s.email && (
            <Row icon={Mail} label="Email">
              <a href={`mailto:${s.email}`} className="hover:text-gold-600">
                {s.email}
              </a>
            </Row>
          )}
          {s.address && (
            <Row icon={MapPin} label="Visit us">
              <Link href="/location" className="hover:text-gold-600">
                {s.address} · <span className="underline decoration-gold-500/50 underline-offset-4">See the map</span>
              </Link>
            </Row>
          )}
        </dl>

        <SocialLinks settings={s} className="mt-8 eyebrow" linkClassName="hover:text-forest-800" />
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
    <div className="flex gap-4">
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
