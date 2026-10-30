// Ready-to-send WhatsApp text. Sending costs nothing and needs no account, because a person
// presses send in their own WhatsApp.

type Details = {
  spaName: string;
  customerName: string;
  serviceName: string;
  when: string;
  reference: string;
  address: string;
};

const firstName = (name: string) => name.trim().split(/\s+/)[0];

const lines = (...parts: string[]) => parts.filter(Boolean).join("\n");

const where = (address: string) => (address ? `Where: ${address}` : "");

export function confirmationMessage(d: Details): string {
  return lines(
    `Hello ${firstName(d.customerName)}, your booking at ${d.spaName} is confirmed.`,
    `Treatment: ${d.serviceName}`,
    `When: ${d.when}`,
    where(d.address),
    `Reference: ${d.reference}`,
    "We look forward to welcoming you.",
  );
}

export function reminderMessage(d: Details): string {
  return lines(
    `Hello ${firstName(d.customerName)}, a reminder of your appointment tomorrow at ${d.spaName}.`,
    `Treatment: ${d.serviceName}`,
    `When: ${d.when}`,
    where(d.address),
    `Reference: ${d.reference}`,
    "If you can't make it, please let us know.",
  );
}

/** Sent by the guest, so the spa hears about the booking straight away. */
export function spaNoticeMessage(d: Details): string {
  return lines(
    `Hello ${d.spaName}, I just booked online.`,
    `Name: ${d.customerName}`,
    `Treatment: ${d.serviceName}`,
    `When: ${d.when}`,
    `Reference: ${d.reference}`,
  );
}
