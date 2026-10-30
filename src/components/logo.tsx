import Image from "next/image";
import { BRAND } from "@/lib/brand";

const WIDE_LOGO = { width: 1421, height: 397, sizes: "14rem" };

/** The face-and-leaves mark from the owner's logo, drawn in the current text colour. */
export function LeafMark({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`block bg-current ${className}`}
      style={{
        maskImage: "url(/brand/mark-mask.png)",
        maskSize: "contain",
        maskPosition: "center",
        maskRepeat: "no-repeat",
      }}
    />
  );
}

export function Logo({ light = false, className = "h-11 w-auto" }: { light?: boolean; className?: string }) {
  return (
    <Image
      {...WIDE_LOGO}
      src={light ? "/brand/logo-h-gold.png" : "/brand/logo-h.png"}
      alt={BRAND.name}
      loading="eager"
      className={className}
    />
  );
}

/** The header's logo: it turns gold when the page reaches candlelight. */
export function HeaderLogo() {
  return (
    <span className="relative block">
      <Image
        {...WIDE_LOGO}
        src="/brand/logo-h.png"
        alt={BRAND.name}
        loading="eager"
        className="h-11 w-auto transition-opacity duration-700 group-data-[night=true]:opacity-0 md:h-14"
      />
      <Image
        {...WIDE_LOGO}
        src="/brand/logo-h-gold.png"
        alt=""
        loading="eager"
        className="absolute inset-0 h-11 w-auto opacity-0 transition-opacity duration-700 group-data-[night=true]:opacity-100 md:h-14"
      />
    </span>
  );
}
