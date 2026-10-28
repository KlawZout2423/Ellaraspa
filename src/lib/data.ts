import "server-only";
import { createPublicClient } from "./supabase/server";
import type { Service, Settings } from "./types";

export const DEFAULT_SETTINGS: Settings = {
  spa_name: "Elara Spa",
  tagline: "A sanctuary for rest and renewal",
  phone: "",
  email: "",
  address: "",
  open_hour: 9,
  close_hour: 22,
  capacity: 3,
  max_days_ahead: 60,
  timezone: "Africa/Lagos",
  currency: "NGN",
  whatsapp: "",
  about: "",
  map_query: "",
};

export async function getSettings(): Promise<Settings> {
  const { data, error } = await createPublicClient()
    .from("spa_settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle();
  if (error) throw new Error(`Could not load spa settings: ${error.message}`);
  return { ...DEFAULT_SETTINGS, ...(data ?? {}) };
}

export async function getActiveServices(): Promise<Service[]> {
  const { data, error } = await createPublicClient()
    .from("services")
    .select("*")
    .eq("active", true)
    .order("sort_order")
    .order("name");
  if (error) throw new Error(`Could not load services: ${error.message}`);
  return (data ?? []).map((s) => ({ ...s, price: Number(s.price) }));
}
