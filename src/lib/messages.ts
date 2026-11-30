// Ready-to-send WhatsApp text. Sending costs nothing and needs no account, because a person
// presses send in their own WhatsApp.

type Details = {
  spaName: string;
  customerName: string;
  serviceName: string;
  when: string;
  reference: string;
  address: string;
  /** The guest's own booking page, from bookingLink(). Empty leaves the line out. */
  link: string;
  /** True only when Hubtel has received the money; staff bookings stay pay-at-spa. */
  paid?: boolean;
};

/** The guest's booking page: details, a change request, and feedback after the visit. */
export function bookingLink(siteUrl: string, reference: string): string {
  return `${siteUrl}/book/${reference}`;
}

const firstName = (name: string) => name.trim().split(/\s+/)[0];

const lines = (...parts: string[]) => parts.filter(Boolean).join("\n");

const where = (address: string) => (address ? `Where: ${address}` : "");

const yourBooking = (link: string) => (link ? `Your booking: ${link}` : "");
const paymentReceived = (paid: boolean) => (paid ? "Payment received." : "");

export function confirmationMessage(d: Details): string {
  return lines(
    `Hello ${firstName(d.customerName)}, your booking at ${d.spaName} is confirmed.`,
    `Treatment: ${d.serviceName}`,
    `When: ${d.when}`,
    where(d.address),
    `Reference: ${d.reference}`,
    paymentReceived(Boolean(d.paid)),
    yourBooking(d.link),
    "We look forward to welcoming you.",
  );
}

export function reminderMessage(d: Details): string {
  return lines(
    `Hello ${firstName(d.customerName)}, a reminder of your appointment at ${d.spaName}.`,
    `Treatment: ${d.serviceName}`,
    `When: ${d.when}`,
    where(d.address),
    `Reference: ${d.reference}`,
    paymentReceived(Boolean(d.paid)),
    yourBooking(d.link),
    "If you can't make it, please let us know.",
  );
}

/** Sent after the visit. The booking page shows the feedback form once the visit is completed. */
export function feedbackMessage(d: Details): string {
  return lines(
    `Hello ${firstName(d.customerName)}, thank you for visiting ${d.spaName}.`,
    `We'd love to hear how your ${d.serviceName} went. It only takes a moment:`,
    d.link,
  );
}

/** Sent by the guest, so the spa hears about the booking straight away. */
export function spaNoticeMessage(d: Omit<Details, "link">): string {
  return lines(
    `Hello ${d.spaName}, I just booked online.`,
    `Name: ${d.customerName}`,
    `Treatment: ${d.serviceName}`,
    `When: ${d.when}`,
    `Reference: ${d.reference}`,
  );
}
