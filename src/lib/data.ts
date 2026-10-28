import "server-only";
import { cache } from "react";
import { createPublicClient } from "./supabase/server";
import type { Service, Settings } from "./types";

export const DEFAULT_SETTINGS: Settings = {
  spa_name: "Elara Spa",
  tagline: "A sanctuary for rest and renewal",
  phone: "+233 24 123 4567",
  email: "care@elaraspa.com",
  address: "Airport Residential Area, Accra, Ghana",
  open_hour: 9,
  close_hour: 22,
  capacity: 3,
  max_days_ahead: 60,
  timezone: "Africa/Accra",
  currency: "GHS",
  whatsapp: "+233241234567",
  about: "A quiet sanctuary in Accra dedicated to restorative massage, facials, and unhurried body rituals.",
  map_query: "Airport Residential Area, Accra, Ghana",
};

/**
 * Spa settings, fetched once per request. Falls back to defaults on a network
 * hiccup so one failed lookup doesn't take the whole page down.
 */
export const getSettings = cache(async (): Promise<Settings> => {
  const { data, error } = await createPublicClient()
    .from("spa_settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle();
  if (error) {
    if (error.message.includes("schema cache")) {
      throw new Error(`Could not load spa settings: ${error.message}`);
    }
    // Next.js intentionally rejects in-flight fetches when static prerendering finishes.
    if (!error.message.includes("prerender is complete")) {
      console.error("Could not load spa settings, using defaults:", error.message);
    }
    return DEFAULT_SETTINGS;
  }
  return { ...DEFAULT_SETTINGS, ...(data ?? {}) };
});

export const DEFAULT_SERVICES: Service[] = [
  {
    id: "default-swedish",
    name: "Swedish Massage",
    description: "Long, flowing strokes that ease tension and calm the mind.",
    price: 500,
    active: true,
    sort_order: 1,
  },
  {
    id: "default-deep-tissue",
    name: "Deep Tissue Massage",
    description: "Firm, focused pressure for knots and lingering muscle tension.",
    price: 600,
    active: true,
    sort_order: 2,
  },
  {
    id: "default-hot-stone",
    name: "Hot Stone Therapy",
    description: "Warm basalt stones melt away stress and stiffness.",
    price: 750,
    active: true,
    sort_order: 3,
  },
  {
    id: "default-aromatherapy",
    name: "Aromatherapy Massage",
    description: "A gentle massage with essential oils chosen for your mood.",
    price: 550,
    active: true,
    sort_order: 4,
  },
  {
    id: "default-facial",
    name: "Signature Facial",
    description: "Cleanse, exfoliate and hydrate for a fresh, radiant glow.",
    price: 450,
    active: true,
    sort_order: 5,
  },
  {
    id: "default-scrub",
    name: "Body Scrub & Wrap",
    description: "Polish and nourish the skin, finished with a soothing wrap.",
    price: 550,
    active: true,
    sort_order: 6,
  },
];

async function fetchServices() {
  return createPublicClient()
    .from("services")
    .select("*")
    .eq("active", true)
    .order("sort_order")
    .order("name");
}

export const getActiveServices = cache(async (): Promise<Service[]> => {
  let { data, error } = await fetchServices();

  // Retry once on transient network failure
  if (error && error.message.includes("fetch failed")) {
    await new Promise((res) => setTimeout(res, 400));
    const retry = await fetchServices();
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    if (error.message.includes("schema cache")) {
      throw new Error(`Could not load services: ${error.message}`);
    }
    if (!error.message.includes("prerender is complete")) {
      console.error("Could not load services, using defaults:", error.message);
    }
    return DEFAULT_SERVICES;
  }

  return (data ?? []).map((s) => ({ ...s, price: Number(s.price) }));
});
