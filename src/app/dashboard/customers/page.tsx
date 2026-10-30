import type { Metadata } from "next";
import Link from "next/link";
import { Reveal, Swap } from "@/components/motion";
import { PageHeader, PanelSkeleton, StatusBadge } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { telHref, whatsappHref } from "@/lib/contact";
import { groupCustomers, searchCustomers } from "@/lib/customers";
import { getSettings } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatTime, nowMs } from "@/lib/time";

export const metadata: Metadata = { title: "Customers" };

const COLUMNS = "id, reference, service_name, customer_name, customer_phone, customer_email, start_at, status";

export default function CustomersPage({ searchParams }: PageProps<"/dashboard/customers">) {
  return (
    <>
      <PageHeader title="Customers" description="Everyone who has booked, with their visit history." />
      <div className="p-5 sm:p-8">
        <Reveal fallback={<PanelSkeleton className="h-96" />}>
          <CustomerList searchParams={searchParams} />
        </Reveal>
      </div>
    </>
  );
}

async function CustomerList({ searchParams }: Pick<PageProps<"/dashboard/customers">, "searchParams">) {
  await requireStaff();
  const [params, settings] = await Promise.all([searchParams, getSettings()]);
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const tz = settings.timezone;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .select(COLUMNS)
    .order("start_at", { ascending: false })
    .limit(5000);
  if (error) throw new Error(error.message);

  const customers = searchCustomers(groupCustomers(data ?? [], nowMs()), q);

  return (
    <div className="space-y-5">
      <form className="flex gap-2" action="/dashboard/customers">
        <input name="q" defaultValue={q} placeholder="Name or phone number" className="field min-w-0 flex-1 sm:max-w-xs" />
        <button className="btn-outline btn-sm" type="submit">
          Search
        </button>
      </form>

      <Swap id={q}>
        {customers.length === 0 ? (
          <p className="card p-8 text-center text-sm text-stone-500">No customers found.</p>
        ) : (
          <ul className="space-y-3">
            {customers.map((c) => (
              <li key={c.key} className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-medium text-forest-950">
                      {c.name}
                      {c.returning && <Badge className="bg-forest-100 text-forest-800">Returning</Badge>}
                      {c.missedBefore && <Badge className="bg-red-50 text-red-700">Missed before</Badge>}
                    </p>
                    <p className="mt-0.5 text-sm text-stone-600">
                      <a href={telHref(c.phone)} className="underline">
                        {c.phone}
                      </a>
                      {" · "}
                      <a href={whatsappHref(c.phone)} target="_blank" rel="noopener noreferrer" className="underline">
                        WhatsApp
                      </a>
                      {c.email && ` · ${c.email}`}
                    </p>
                  </div>
                  <p className="text-xs text-stone-500">
                    {c.completed} completed · {c.upcoming} upcoming · {c.cancelled} cancelled · {c.noShows} no-show
                    {c.noShows === 1 ? "" : "s"}
                  </p>
                </div>
                <details className="mt-3 border-t border-cream-200 pt-3 text-sm">
                  <summary className="cursor-pointer text-forest-800">
                    {c.history.length} booking{c.history.length === 1 ? "" : "s"}
                  </summary>
                  <ul className="mt-2 divide-y divide-cream-100">
                    {c.history.map((b) => (
                      <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                        <Link href={`/dashboard/bookings/${b.id}`} className="text-forest-900 hover:text-gold-600">
                          {formatDate(b.start_at, tz, "short")}, {formatTime(b.start_at, tz)} · {b.service_name}
                        </Link>
                        <StatusBadge status={b.status} />
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
        )}
      </Swap>
    </div>
  );
}

function Badge({ className, children }: { className: string; children: React.ReactNode }) {
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${className}`}>{children}</span>;
}
