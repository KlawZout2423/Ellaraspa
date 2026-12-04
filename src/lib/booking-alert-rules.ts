/**
 * Pure rules for the receptionist's new-booking alerts.
 *
 * No `server-only` import: the tests load this module, and the browser provider
 * uses the same helpers as the server query.
 */

export const ALERT_LIMIT = 20;
export const READ_LIMIT = 200;
export const ALERT_WINDOW_HOURS = 24;

/** Columns the server and the browser both need to build an alert. */
export const ALERT_COLUMNS =
  "id, reference, customer_name, service_name, start_at, created_at, payment_paid_at, status, source, payment_status";

export type BookingAlertRow = {
  id: string;
  reference: string;
  customer_name: string;
  service_name: string;
  start_at: string;
  created_at: string;
  payment_paid_at: string | null;
  status: string;
  source: string;
  payment_status: string | null;
};

export type BookingAlert = {
  id: string;
  reference: string;
  customerName: string;
  serviceName: string;
  startAt: string;
  /** When Hubtel confirmed the money, falling back to the booking's creation time. */
  paidAt: string;
};

/** The only event reception should hear: money confirmed on an online booking. */
export function isPaidOnlineBooking(row: BookingAlertRow): boolean {
  return (
    row.source === "online" &&
    row.status === "confirmed" &&
    row.payment_status === "paid"
  );
}

export function toBookingAlert(row: BookingAlertRow): BookingAlert {
  return {
    id: row.id,
    reference: row.reference,
    customerName: row.customer_name,
    serviceName: row.service_name,
    startAt: row.start_at,
    paidAt: row.payment_paid_at ?? row.created_at,
  };
}

/** Newest payment first, one entry per booking, capped so the panel stays small. */
export function upsertAlert(
  alerts: BookingAlert[],
  alert: BookingAlert,
  limit = ALERT_LIMIT,
): BookingAlert[] {
  return [alert, ...alerts.filter((a) => a.id !== alert.id)]
    .sort((a, b) => Date.parse(b.paidAt) - Date.parse(a.paidAt))
    .slice(0, limit);
}

export function removeAlert(alerts: BookingAlert[], id: string): BookingAlert[] {
  return alerts.filter((a) => a.id !== id);
}

/** Read IDs come from localStorage, so treat anything unexpected as "nothing read". */
export function parseReadIds(raw: string | null): string[] {
  if (!raw) return [];
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(value)) return [];
  const ids = value.filter((id): id is string => typeof id === "string" && id.length > 0);
  return [...new Set(ids)].slice(-READ_LIMIT);
}

export function addReadIds(readIds: string[], ids: string[], limit = READ_LIMIT): string[] {
  return [...new Set([...readIds, ...ids.filter(Boolean)])].slice(-limit);
}

export function countUnread(alerts: BookingAlert[], readIds: string[]): number {
  const read = new Set(readIds);
  return alerts.filter((a) => !read.has(a.id)).length;
}

export function readStorageKey(staffId: string): string {
  return `elara:booking-alerts:read:v1:${staffId}`;
}

export function muteStorageKey(staffId: string): string {
  return `elara:booking-alerts:mute:v1:${staffId}`;
}
