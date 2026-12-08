import type { Metadata } from "next";
import { Reveal } from "@/components/motion";
import { PageHeader, PanelSkeleton } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Service } from "@/lib/types";
import { AllServicesSwitch } from "./all-services-switch";
import { ServiceForm } from "./service-form";

export const metadata: Metadata = { title: "Services" };

export default function ServicesPage() {
  return (
    <>
      <PageHeader
        title="Services & prices"
        description="Every treatment is booked as a one-hour appointment."
      />
      <div className="p-5 sm:p-8">
        <Reveal fallback={<PanelSkeleton className="h-96" />}>
          <ServiceList />
        </Reveal>
      </div>
    </>
  );
}

async function ServiceList() {
  await requireOwner();
  const supabase = await createClient();
  const { data, error } = await supabase.from("services").select("*").order("sort_order").order("name");
  if (error) throw new Error(error.message);
  const services = (data ?? []).map((s) => ({ ...s, price: Number(s.price) })) as Service[];

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <AllServicesSwitch services={services} />
      <section className="card border-gold-300 p-6 xl:col-span-2">
        <h2 className="mb-4 font-display text-xl text-forest-900">Add a service</h2>
        <ServiceForm />
      </section>
      {services.map((s) => (
        <section key={s.id} className={`card p-6 ${s.active ? "" : "opacity-70"}`}>
          <h2 className="mb-4 flex items-center gap-2 font-display text-xl text-forest-900">
            {s.name}
            {!s.active && (
              <span className="rounded-full bg-stone-100 px-2 py-0.5 font-sans text-xs text-stone-500">
                Hidden
              </span>
            )}
          </h2>
          <ServiceForm service={s} />
        </section>
      ))}
    </div>
  );
}
