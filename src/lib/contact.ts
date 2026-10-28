import type { Settings } from "./types";

const digits = (value: string) => value.replace(/\D/g, "");

export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

export function whatsappHref(number: string, message?: string): string {
  const text = message ? `?text=${encodeURIComponent(message)}` : "";
  return `https://wa.me/${digits(number)}${text}`;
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
