import "server-only";
import {
  ALERT_COLUMNS,
  ALERT_LIMIT,
  ALERT_WINDOW_HOURS,
  toBookingAlert,
  type BookingAlert,
  type BookingAlertRow,
} from "./booking-alert-rules";
import { createClient } from "./supabase/server";

/**
 * Paid online bookings from the last day, for the first paint of the dashboard.
 * A failure here must never take the dashboard down, so it returns an empty list.
 */
export async function getRecentBookingAlerts(): Promise<BookingAlert[]> {
  // `createClient` awaits `connection()`, so the clock is read at request time.
  const supabase = await createClient();
  const since = new Date(Date.now() - ALERT_WINDOW_HOURS * 60 * 60 * 1000).toISOString();

  const { data, error } = await supabase
    .from("bookings")
    .select(ALERT_COLUMNS)
    .eq("source", "online")
    .eq("status", "confirmed")
    .eq("payment_status", "paid")
    .gte("payment_paid_at", since)
    .order("payment_paid_at", { ascending: false })
    .limit(ALERT_LIMIT);

  if (error) {
    console.warn(`Could not load booking alerts: ${error.message}`);
    return [];
  }

  return ((data ?? []) as BookingAlertRow[]).map(toBookingAlert);
}
