import { getRecentBookingAlerts } from "@/lib/booking-alerts";
import { requireStaff } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { BookingAlertsProvider } from "./booking-alerts";

/** Server half of the alert: the staff member, the spa clock and a day of paid bookings. */
export async function AlertsPanel({ children }: { children: React.ReactNode }) {
  const [staff, settings, initialAlerts] = await Promise.all([
    requireStaff(),
    getSettings(),
    getRecentBookingAlerts(),
  ]);

  return (
    <BookingAlertsProvider
      staffId={staff.id}
      timezone={settings.timezone}
      initialAlerts={initialAlerts}
    >
      {children}
    </BookingAlertsProvider>
  );
}
