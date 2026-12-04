import Image from "next/image";
import { BRAND } from "@/lib/brand";
import { formatPrice } from "@/lib/format";
import { serviceImage } from "@/lib/service-images";
import type { Service } from "@/lib/types";
import { CallCard } from "./call-buttons";

/** Desktop only: a tall photo panel that always shows what is being booked, with the call buttons. */
export function BookingSide({
  service,
  currency,
  day,
  time,
  discountedPrice,
  phones,
  onChange,
}: {
  service?: Service;
  currency: string;
  day?: string;
  time?: string;
  discountedPrice?: number;
  phones: string[];
  onChange: () => void;
}) {
  return (
    <aside className="relative isolate hidden min-h-[36rem] flex-col justify-between gap-8 overflow-hidden p-8 xl:p-12 lg:sticky lg:top-(--head) lg:h-[calc(100vh-var(--head))] lg:self-start text-cream-50 lg:flex">
      <Image
        src={service ? serviceImage(service.name, service.image) : "/images/candles-towels.jpg"}
        alt=""
        fill
        sizes="(min-width: 1024px) 32vw, 1px"
        className="-z-10 object-cover"
      />
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-forest-950/25 via-forest-950/50 to-forest-950/95" />
      <div key={service?.id ?? "none"} className="value-in">
        <p className="eyebrow text-gold-300">{service ? "Your treatment" : "Your booking"}</p>
        <p className="mt-2 font-display text-5xl leading-none font-light">{service ? service.name : BRAND.promise}</p>
        {service ? (
          <p className="mt-2 flex flex-wrap items-center gap-x-2 text-sm text-cream-200">
            60 minutes ·{" "}
            {discountedPrice !== undefined ? (
              <>
                <span className="line-through opacity-65">{formatPrice(service.price, currency)}</span>{" "}
                <strong className="font-semibold text-gold-300">{formatPrice(discountedPrice, currency)}</strong>
              </>
            ) : (
              formatPrice(service.price, currency)
            )}
            <button type="button" onClick={onChange} className="min-h-8 text-gold-300 underline">
              Change
            </button>
          </p>
        ) : (
          <p className="mt-2 text-sm text-cream-200">Choose a treatment to begin.</p>
        )}
        <dl className="mt-6 space-y-2 text-sm">
          {[
            ["Day", day],
            ["Time", time],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 border-t border-gold-300/30 pt-2">
              <dt className="text-cream-200">{label}</dt>
              <dd className={value ? "text-right" : "text-forest-300"}>{value ?? "—"}</dd>
            </div>
          ))}
        </dl>
      </div>
      <CallCard phones={phones} />
    </aside>
  );
}
