import Image from "next/image";
import { formatPrice } from "@/lib/format";
import { serviceImage } from "@/lib/service-images";
import type { Service } from "@/lib/types";

/** The chosen treatment's photo, kept at the top of the later screens so it feels like one booking. */
export function TreatmentStrip({
  service,
  currency,
  detail,
  changeLabel = "Change",
  onChange,
}: {
  service: Service;
  currency: string;
  detail: string;
  changeLabel?: string;
  onChange: () => void;
}) {
  return (
    <div className="relative isolate h-24 overflow-hidden rounded-2xl text-cream-50">
      <Image
        src={serviceImage(service.name, service.image)}
        alt=""
        fill
        sizes="(min-width: 672px) 42rem, 100vw"
        className="-z-10 object-cover"
      />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-forest-950/90 to-forest-950/20" />
      <button
        type="button"
        onClick={onChange}
        className="absolute top-3 right-3 min-h-8 rounded-full bg-cream-50/90 px-3 text-xs font-medium text-forest-900 transition active:scale-95"
      >
        {changeLabel}
      </button>
      <div className="absolute inset-x-4 bottom-3 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-display text-3xl leading-none">{service.name}</p>
          <p className="mt-1 text-xs text-cream-200">{detail}</p>
        </div>
        <p className="shrink-0 text-sm font-medium text-gold-300">{formatPrice(service.price, currency)}</p>
      </div>
    </div>
  );
}
