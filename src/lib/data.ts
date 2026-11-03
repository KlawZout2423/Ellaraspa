import "server-only";
import { cache } from "react";
import { BRAND, OWNER_SERVICES, customerServices, dropPlaceholders } from "./brand";
import { packagePhoto } from "./packages";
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

async function fetchSettings() {
  return createPublicClient()
    .from("spa_settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle();
}

/**
 * Spa settings, fetched once per request. Falls back to defaults on a network
 * hiccup so one failed lookup doesn't take the whole page down.
 */
export const getSettings = cache(async (): Promise<Settings> => {
  let { data, error } = await fetchSettings();

  if (error && error.message.includes("fetch failed")) {
    await new Promise((res) => setTimeout(res, 350));
    const retry = await fetchSettings();
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    if (error.message.includes("schema cache")) {
      throw new Error(`Could not load spa settings: ${error.message}`);
    }
    return DEFAULT_SETTINGS;
  }
  return { ...DEFAULT_SETTINGS, ...dropPlaceholders(data ?? {}) };
});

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
    await new Promise((res) => setTimeout(res, 350));
    const retry = await fetchServices();
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    if (error.message.includes("schema cache")) {
      throw new Error(`Could not load services: ${error.message}`);
    }
    return OWNER_SERVICES;
  }

  return customerServices((data ?? []).map((s) => ({ ...s, price: Number(s.price) })));
});

/**
 * Packages shown on the home page. Never fails the page: if the packages table
 * is missing (database update 0009 not run yet) or unreachable, the section hides.
 */
export const getActivePackages = cache(async (): Promise<Package[]> => {
  const { data, error } = await createPublicClient()
    .from("packages")
    .select("*")
    .eq("active", true)
    .order("sort_order")
    .order("name");
  if (error) {
    console.warn("Could not load packages:", error.message);
    return [];
  }
  return (data ?? []).map((p) => ({
    ...p,
    price: Number(p.price),
    includes: p.includes ?? [],
    image: packagePhoto(p.image),
  }));
});
