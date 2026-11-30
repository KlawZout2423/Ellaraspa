import type { Service } from "./types";

/** The owner's real details, taken from the logo and flyers. */
export const BRAND = {
  name: "Elara Spa & Wellness Center",
  promise: "Your well-being is our priority",
  phone: "0248502367",
  phoneAlt: "0207143662",
  address: "Mirage, Ho",
  // Searching "Ho Mirage" alone drops the map pin in the Volta River.
  mapQuery: "Mirage, Ho, Ghana",
  directions: "In the storey building in front of Mirage Pub.",
} as const;

const ownerService = (id: string, name: string, description: string, sort_order: number): Service => ({
  id: `owner-${id}`,
  name,
  description,
  image: "",
  price: 0,
  active: true,
  sort_order,
});

/** The services on the flyers. Shown until the real rows from the database take over. */
export const OWNER_SERVICES: Service[] = [
  ownerService("massage", "Massage Therapy", "Release Tension | Restore Balance", 1),
  ownerService("facial", "Facial Treatments", "Healthy Skin | Natural Glow", 2),
  ownerService("body", "Body Treatments", "Nourish | Rejuvenate", 3),
  ownerService("nails", "Nail Care", "Healthy Nails / Lasting Confidence", 4),
  ownerService("wellness", "Wellness & Relaxation", "Mind | Body | Spirit", 5),
];

/** Values seeded by early migrations to make the site look complete. None of them are real. */
const PLACEHOLDERS: Record<string, unknown[]> = {
  spa_name: ["Elara Spa"],
  tagline: ["A sanctuary for rest and renewal"],
  phone: ["+233 24 123 4567", "+234 800 000 0000"],
  whatsapp: ["+233241234567", "+234 800 000 0000"],
  email: ["care@elaraspa.com", "hello@elaraspa.example"],
  address: ["Airport Residential Area, Accra, Ghana", "12 Admiralty Way, Lekki Phase 1, Lagos", "Ho, Volta Region, Ghana"],
  map_query: ["Airport Residential Area, Accra, Ghana", "Admiralty Way, Lekki Phase 1, Lagos", "Ho, Volta Region, Ghana"],
  about: [
    "A quiet sanctuary in Accra dedicated to restorative massage, facials, and unhurried body rituals.",
    "Elara was born from a simple idea: everyone deserves an hour that belongs only to them. Our therapists combine time-honoured massage techniques with natural, locally sourced botanicals to help you rest, recover and feel like yourself again.",
  ],
};

/** Removes seeded placeholder values, so a customer can never be shown one. */
export function dropPlaceholders<T extends object>(row: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(row).filter(([key, value]) => !PLACEHOLDERS[key]?.includes(value)),
  ) as Partial<T>;
}

/**
 * What customers may choose from: every treatment switched on under Services, with prices as
 * numbers. Nothing is hidden by name, so ticking Active is all it takes to offer a treatment.
 */
export function customerServices(rows: (Omit<Service, "price"> & { price: number | string })[]): Service[] {
  return rows.map((s) => ({ ...s, price: Number(s.price) }));
}

/** Services not yet in the database can be shown but not booked. */
export function isPlaceholderService(id: string): boolean {
  return id.startsWith("owner-");
}

/** Splits a flyer line like "Release Tension | Restore Balance" into words people can pick. */
export function needsOf(description: string): string[] {
  const parts = description.split(/\s+[|/]\s+/).map((part) => part.trim()).filter(Boolean);
  return parts.length > 1 ? parts : [];
}
