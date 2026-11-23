import type { Metadata } from "next";
import { connection } from "next/server";
import { BookingWizard } from "@/components/booking/booking-wizard";
import { Reveal } from "@/components/motion";
import { getActivePackages, getActiveServices, getSettings } from "@/lib/data";
import { todayIn } from "@/lib/time";

export const metadata: Metadata = { title: "Book an appointment" };

export default function BookPage({ searchParams }: PageProps<"/book">) {
  return (
    <div className="mx-auto max-w-2xl px-5 py-8 sm:py-12 lg:max-w-none lg:p-0">
      <Reveal fallback={<div className="card h-96 skeleton" />}>
        <Flow searchParams={searchParams} />
      </Reveal>
    </div>
  );
}

async function Flow({ searchParams }: Pick<PageProps<"/book">, "searchParams">) {
  // Today's date belongs to the visit, so this waits for one rather than rendering ahead of time.
  const [{ service }, services, packages, settings] = await Promise.all([
    searchParams,
    getActiveServices(),
    getActivePackages(),
    getSettings(),
    connection(),
  ]);
  return (
    <BookingWizard
      services={services}
      timezone={settings.timezone}
      currency={settings.currency}
      today={todayIn(settings.timezone)}
      maxDaysAhead={settings.max_days_ahead}
      phones={[settings.phone, settings.phone_alt].filter(Boolean)}
      packages={packages}
      whatsapp={settings.whatsapp}
      initialServiceId={typeof service === "string" ? service : undefined}
    />
  );
}
