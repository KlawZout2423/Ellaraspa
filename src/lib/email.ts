import "server-only";
import { formatPrice } from "./format";
import { formatDate, formatTime } from "./time";
import type { Settings } from "./types";

type Confirmation = {
  to: string;
  customerName: string;
  reference: string;
  serviceName: string;
  price: number;
  startAt: string;
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/**
 * Sends a booking confirmation through Resend when RESEND_API_KEY and
 * EMAIL_FROM are set. Silently does nothing otherwise.
 */
export async function sendBookingConfirmation(booking: Confirmation, settings: Settings) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) return;

  const when = `${formatDate(booking.startAt, settings.timezone)} at ${formatTime(booking.startAt, settings.timezone)}`;
  const contact = [settings.phone, settings.phone_alt, settings.address].filter(Boolean).map(escapeHtml).join(" · ");
  const html = `
    <div style="font-family:Georgia,serif;background:#fdf3e7;padding:32px;color:#2f3e20">
      <div style="max-width:520px;margin:auto;background:#fff;border-top:4px solid #b3873a;padding:32px">
        <h1 style="margin:0 0 8px;font-weight:normal">${escapeHtml(settings.spa_name)}</h1>
        <p>Dear ${escapeHtml(booking.customerName)}, your appointment is confirmed. Payment received.</p>
        <table style="width:100%;border-collapse:collapse;margin:16px 0">
          <tr><td style="padding:6px 0;color:#6b6b6b">Treatment</td><td>${escapeHtml(booking.serviceName)}</td></tr>
          <tr><td style="padding:6px 0;color:#6b6b6b">When</td><td>${escapeHtml(when)}</td></tr>
          <tr><td style="padding:6px 0;color:#6b6b6b">Price</td><td>${escapeHtml(formatPrice(booking.price, settings.currency))}</td></tr>
          <tr><td style="padding:6px 0;color:#6b6b6b">Reference</td><td><strong>${escapeHtml(booking.reference)}</strong></td></tr>
        </table>
        <p>To change or cancel, please contact us and quote your reference.</p>
        ${contact ? `<p style="color:#6b6b6b">${contact}</p>` : ""}
      </div>
    </div>`;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: booking.to,
        subject: `Your ${settings.spa_name} booking – ${when}`,
        html,
      }),
    });
    if (!res.ok) console.error("Confirmation email failed:", res.status, await res.text());
  } catch (err) {
    console.error("Confirmation email failed:", err);
  }
}

type RefundNotice = {
  to: string;
  customerName: string;
  reference: string;
  serviceName: string;
  price: number;
  startAt: string;
};

/** Sent after an owner-approved refund. Silent when email is not configured. */
export async function sendRefundNotice(booking: RefundNotice, settings: Settings) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) return;

  const when = `${formatDate(booking.startAt, settings.timezone)} at ${formatTime(booking.startAt, settings.timezone)}`;
  const html = `
    <div style="font-family:Georgia,serif;background:#fdf3e7;padding:32px;color:#2f3e20">
      <div style="max-width:520px;margin:auto;background:#fff;border-top:4px solid #b3873a;padding:32px">
        <h1 style="margin:0 0 8px;font-weight:normal">${escapeHtml(settings.spa_name)}</h1>
        <p>Dear ${escapeHtml(booking.customerName)}, we have cancelled your booking and refunded ${escapeHtml(formatPrice(booking.price, settings.currency))} through Hubtel.</p>
        <table style="width:100%;border-collapse:collapse;margin:16px 0">
          <tr><td style="padding:6px 0;color:#6b6b6b">Treatment</td><td>${escapeHtml(booking.serviceName)}</td></tr>
          <tr><td style="padding:6px 0;color:#6b6b6b">When</td><td>${escapeHtml(when)}</td></tr>
          <tr><td style="padding:6px 0;color:#6b6b6b">Reference</td><td><strong>${escapeHtml(booking.reference)}</strong></td></tr>
        </table>
        <p>The time is now free. Contact us if you would like to rebook.</p>
      </div>
    </div>`;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: booking.to,
        subject: `Your ${settings.spa_name} booking was cancelled and refunded`,
        html,
      }),
    });
    if (!res.ok) console.error("Refund notice failed:", res.status, await res.text());
  } catch (err) {
    console.error("Refund notice failed:", err);
  }
}
