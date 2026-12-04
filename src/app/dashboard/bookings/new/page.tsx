import type { Metadata } from "next";
import { Reveal } from "@/components/motion";
import { BookingFlow } from "@/components/booking-flow";
import { PageHeader, PanelSkeleton } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { getActivePackages, getActiveServices, getSettings } from "@/lib/data";
import { isDateString, todayIn } from "@/lib/time";

export const metadata: Metadata = { title: "New booking" };

export default function NewBookingPage({ searchParams }: PageProps<"/dashboard/bookings/new">) {
  return (
    <>
      <PageHeader title="New booking" description="For walk-ins and phone bookings." />
      <div className="p-5 sm:p-8">
        <Reveal fallback={<PanelSkeleton className="h-[32rem]" />}>
          <Flow searchParams={searchParams} />
        </Reveal>
      </div>
    </>
  );
}

async function Flow({ searchParams }: Pick<PageProps<"/dashboard/bookings/new">, "searchParams">) {
  await requireStaff();
  const [{ date, start }, services, packages, settings] = await Promise.all([
    searchParams,
    getActiveServices(),
    getActivePackages(),
    getSettings(),
  ]);
  const today = todayIn(settings.timezone);
  return (
    <BookingFlow
      services={services}
      packages={packages}
      timezone={settings.timezone}
      currency={settings.currency}
      today={today}
      maxDaysAhead={settings.max_days_ahead}
      initialDate={isDateString(date) && date >= today ? date : undefined}
      initialStart={typeof start === "string" ? start : undefined}
    />
  );
}
