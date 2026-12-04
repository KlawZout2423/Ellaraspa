import type { Metadata } from "next";
import { Reveal } from "@/components/motion";
import { PageHeader, PanelSkeleton } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { formatMoney } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/time";
import type { CorporateOffer } from "@/lib/types";
import { CorporateOfferForm } from "./offer-form";

export const metadata: Metadata = { title: "Corporate Offers" };

export default function CorporateOffersPage() {
  return (
    <>
      <PageHeader
        title="Corporate offers"
        description="Manage company discount codes. Offers are deactivated rather than deleted to keep booking history."
      />
      <div className="p-5 sm:p-8">
        <Reveal fallback={<PanelSkeleton className="h-96" />}>
          <OfferList />
        </Reveal>
      </div>
    </>
  );
}

async function OfferList() {
  await requireOwner();
  const [settings, supabase] = await Promise.all([getSettings(), createClient()]);
  const [{ data: offerData, error }, { data: usageData }] = await Promise.all([
    supabase.from("corporate_offers").select("*").order("created_at", { ascending: false }),
    supabase
      .from("bookings")
      .select("corporate_offer_id")
      .not("corporate_offer_id", "is", null)
      .neq("status", "cancelled"),
  ]);
  if (offerData === null && error) throw new Error(error.message);

  const offers = ((offerData ?? []) as CorporateOffer[]).map((o) => ({
    ...o,
    discount_value: Number(o.discount_value),
  }));

  const usage = new Map<string, number>();
  for (const row of (usageData ?? []) as { corporate_offer_id: string | null }[]) {
    if (!row.corporate_offer_id) continue;
    usage.set(row.corporate_offer_id, (usage.get(row.corporate_offer_id) ?? 0) + 1);
  }

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <section className="card border-gold-300 p-6 xl:col-span-2">
        <h2 className="mb-4 font-display text-xl text-forest-900">Add a corporate offer</h2>
        <CorporateOfferForm currency={settings.currency} />
      </section>
      {offers.length === 0 ? (
        <p className="text-sm text-stone-600 xl:col-span-2">
          No corporate offers yet. Create one above to give a partner company a discount code.
        </p>
      ) : (
        offers.map((offer) => {
          const used = usage.get(offer.id) ?? 0;
          const expired = Boolean(offer.expires_at && new Date(offer.expires_at).getTime() <= Date.now());
          const summary =
            offer.discount_type === "percent"
              ? `${offer.discount_value}% off`
              : `${formatMoney(offer.discount_value, settings.currency)} off`;
          return (
            <section
              key={offer.id}
              className={`card p-6 ${offer.active && !expired ? "" : "opacity-75"}`}
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-xl text-forest-900">{offer.company_name}</h2>
                  <p className="mt-0.5 text-xs text-stone-500">
                    <span className="font-mono font-semibold text-forest-800">{offer.code}</span>
                    {" · "}
                    {summary}
                    {" · "}
                    {used} {used === 1 ? "use" : "uses"}
                    {offer.max_redemptions ? ` / ${offer.max_redemptions}` : ""}
                    {offer.expires_at ? ` · ends ${formatDate(offer.expires_at, settings.timezone, "short")}` : ""}
                  </p>
                </div>
                {!offer.active ? (
                  <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs text-stone-600">
                    Deactivated
                  </span>
                ) : expired ? (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs text-amber-900">
                    Expired
                  </span>
                ) : (
                  <span className="rounded-full bg-forest-100 px-2.5 py-0.5 text-xs text-forest-800">
                    Active
                  </span>
                )}
              </div>
              <CorporateOfferForm offer={offer} currency={settings.currency} />
            </section>
          );
        })
      )}
    </div>
  );
}
