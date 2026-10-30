import type { Metadata } from "next";
import Image from "next/image";
import { Reveal } from "@/components/motion";
import { BookingFlow } from "@/components/booking-flow";
import { getActiveServices, getSettings } from "@/lib/data";
import { todayIn } from "@/lib/time";

export const metadata: Metadata = { title: "Book an appointment" };

export default function BookPage({ searchParams }: PageProps<"/book">) {
  return (
    <>
      <section className="relative isolate overflow-hidden bg-forest-950 text-cream-50">
        <Image src="/images/massage-hero.jpg" alt="" fill preload sizes="100vw" className="-z-10 object-cover opacity-35" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-forest-950 via-forest-950/80 to-forest-950/30" />
        <div className="mx-auto max-w-6xl px-5 py-16 sm:py-20">
          <p className="eyebrow rise-in text-gold-300">Reservations</p>
          <h1 className="rise-in mt-3 font-display text-6xl font-light [animation-delay:120ms] sm:text-7xl">
            Book your treatment
          </h1>
          <p className="rise-in mt-4 max-w-lg text-cream-200/85 [animation-delay:240ms]">
            Four quick steps. We only show times we can genuinely offer, and you don&apos;t need an
            account.
          </p>
        </div>
      </section>
      <div className="mx-auto max-w-6xl px-5 py-12 sm:py-16">
        <Reveal fallback={<div className="card h-96 skeleton" />}>
          <Flow searchParams={searchParams} />
        </Reveal>
      </div>
    </>
  );
}

async function Flow({ searchParams }: Pick<PageProps<"/book">, "searchParams">) {
  const [{ service }, services, settings] = await Promise.all([
    searchParams,
    getActiveServices(),
    getSettings(),
  ]);
  return (
    <BookingFlow
      mode="public"
      services={services}
      timezone={settings.timezone}
      currency={settings.currency}
      today={todayIn(settings.timezone)}
      maxDaysAhead={settings.max_days_ahead}
      initialServiceId={typeof service === "string" ? service : undefined}
    />
  );
}
