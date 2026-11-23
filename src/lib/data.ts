import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { cache } from "react";
import { BRAND, OWNER_SERVICES, customerServices, dropPlaceholders } from "./brand";
import { packagePhoto } from "./packages";
import { withinLimit } from "./site-read";
import { createPublicClient } from "./supabase/server";
import type { Package, Service, Settings } from "./types";

export const DEFAULT_SETTINGS: Settings = {
  spa_name: BRAND.name,
  tagline: "Relax · Rejuvenate · Restore.",
  phone: BRAND.phone,
  phone_alt: BRAND.phoneAlt,
  email: "",
  address: BRAND.address,
  open_hour: 9,
  close_hour: 22,
  capacity: 2,
  max_days_ahead: 60,
  timezone: "Africa/Accra",
  currency: "GHS",
  whatsapp: "",
  about: "",
  map_query: BRAND.mapQuery,
  directions: BRAND.directions,
  instagram: "",
  tiktok: "",
};

/**
 * Settings, treatments and packages are kept as a saved copy, so pages open without waiting on
 * the database. The dashboard expires a copy the moment the owner saves (see SITE_TAGS).
 */
export const SITE_TAGS = { settings: "spa-settings", services: "services", packages: "packages" } as const;

/** Only edits made straight in Supabase rely on this: they show within the hour. */
const SAVED_COPY = { stale: 300, revalidate: 3600, expire: 30 * 24 * 3600 };

/**
 * Spa settings. Falls back to defaults on a network hiccup so one failed lookup doesn't take the
 * whole page down, and that fallback is never kept as the saved copy.
 */
async function loadSettings(): Promise<Settings> {
  "use cache";
  cacheTag(SITE_TAGS.settings);

  const { data, error } = await withinLimit(
    createPublicClient().from("spa_settings").select("*").eq("id", 1),
  ).maybeSingle();

  if (error) {
    if (error.message.includes("schema cache")) {
      throw new Error(`Could not load spa settings: ${error.message}`);
    }
    cacheLife("seconds");
    return DEFAULT_SETTINGS;
  }
  cacheLife(SAVED_COPY);
  return { ...DEFAULT_SETTINGS, ...dropPlaceholders(data ?? {}) };
}
export const getSettings = cache(loadSettings);

async function loadServices(): Promise<Service[]> {
  "use cache";
  cacheTag(SITE_TAGS.services);

  const { data, error } = await withinLimit(
    createPublicClient().from("services").select("*").eq("active", true).order("sort_order").order("name"),
  );

  if (error) {
    if (error.message.includes("schema cache")) {
      throw new Error(`Could not load services: ${error.message}`);
    }
    cacheLife("seconds");
    return OWNER_SERVICES;
  }
  cacheLife(SAVED_COPY);
  return customerServices(data ?? []);
}
export const getActiveServices = cache(loadServices);

/**
 * Packages shown on the home page. Never fails the page: if the packages table
 * is missing (database update 0009 not run yet) or unreachable, the section hides.
 */
async function loadPackages(): Promise<Package[]> {
  "use cache";
  cacheTag(SITE_TAGS.packages);

  const { data, error } = await withinLimit(
    createPublicClient().from("packages").select("*").eq("active", true).order("sort_order").order("name"),
  );
  if (error) {
    console.warn("Could not load packages:", error.message);
    cacheLife("seconds");
    return [];
  }
  cacheLife(SAVED_COPY);
  return (data ?? []).map((p) => ({
    ...p,
    price: Number(p.price),
    includes: p.includes ?? [],
    image: packagePhoto(p.image),
  }));
}
export const getActivePackages = cache(loadPackages);
