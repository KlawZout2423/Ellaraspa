import type { Settings } from "./types";

const digits = (value: string) => value.replace(/\D/g, "");

export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

export function whatsappHref(number: string, message?: string): string {
  const text = message ? `?text=${encodeURIComponent(message)}` : "";
  // WhatsApp links need the country code, so a local 024... number becomes 23324...
  return `https://wa.me/${digits(number).replace(/^0/, "233")}${text}`;
}

/** The social pages the owner has added in Settings. */
export function socialLinks(settings: Pick<Settings, "instagram" | "tiktok">) {
  return [
    { label: "Instagram", href: settings.instagram },
    { label: "TikTok", href: settings.tiktok },
  ].filter((link) => link.href);
}

export function mapQuery(settings: Settings): string {
  return settings.map_query || settings.address || settings.spa_name;
}

export function mapsEmbedSrc(query: string): string {
  return `https://maps.google.com/maps?q=${encodeURIComponent(query)}&z=15&output=embed`;
}

export function mapsDirectionsHref(query: string): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`;
}
