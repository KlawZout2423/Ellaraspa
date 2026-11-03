import type { Metadata } from "next";
import { Reveal } from "@/components/motion";
import { PageHeader, PanelSkeleton } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Package } from "@/lib/types";
import { PackageForm } from "./package-form";

export const metadata: Metadata = { title: "Packages" };

export default function PackagesPage() {
  return (
    <>
      <PageHeader
        title="Packages"
        description="Shown on the home page. Guests read what's included, then call or WhatsApp to reserve. Packages can't be booked online."
      />
      <div className="p-5 sm:p-8">
        <Reveal fallback={<PanelSkeleton className="h-96" />}>
          <PackageList />
        </Reveal>
      </div>
    </>
  );
}

async function PackageList() {
  await requireOwner();
  const supabase = await createClient();
  const { data, error } = await supabase.from("packages").select("*").order("sort_order").order("name");

  if (error) {
    if (!error.message.includes("schema cache")) throw new Error(error.message);
    return (
      <section className="card max-w-2xl border-gold-300 p-6">
        <h2 className="font-display text-xl text-forest-900">One quick database update first</h2>
        <p className="mt-2 text-sm text-stone-600">
          Packages need a new table. In Supabase, open the SQL editor and run{" "}
          <code className="rounded bg-cream-100 px-1">supabase/migrations/0009_packages_location.sql</code>, then
          reload this page.
        </p>
      </section>
    );
  }

  const packages = (data ?? []).map((p) => ({ ...p, price: Number(p.price), includes: p.includes ?? [] })) as Package[];

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <section className="card border-gold-300 p-6 xl:col-span-2">
        <h2 className="mb-4 font-display text-xl text-forest-900">Add a package</h2>
        <PackageForm />
      </section>
      {packages.map((p) => (
        <section key={p.id} className={`card p-6 ${p.active ? "" : "opacity-70"}`}>
          <h2 className="mb-4 flex items-center gap-2 font-display text-xl text-forest-900">
            {p.name}
            {!p.active && (
              <span className="rounded-full bg-stone-100 px-2 py-0.5 font-sans text-xs text-stone-500">Hidden</span>
            )}
          </h2>
          <PackageForm pkg={p} />
        </section>
      ))}
    </div>
  );
}
