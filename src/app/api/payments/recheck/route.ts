import { expireStalePayments, getPaymentStatus } from "@/lib/booking-actions";
import { STATUS_CHECK_AFTER_MINUTES } from "@/lib/payment";
import { createAdminClient } from "@/lib/supabase/server";

/**
 * Daily fallback for lost Hubtel callbacks. There is deliberately no five-minute
 * cron: Vercel Hobby only runs daily jobs. Normal payments settle through the
 * callback, and a stale pending booking is checked on demand when its guest
 * opens the booking page; this sweep catches the rest.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return new Response("CRON_SECRET is not configured", { status: 503 });
  if (request.headers.get("authorization")?.trim() !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  try {
    // Release abandoned holds before checking the ones Hubtel may still settle.
    await expireStalePayments();
    const admin = createAdminClient();
    const cutoff = new Date(Date.now() - STATUS_CHECK_AFTER_MINUTES * 60_000).toISOString();
    const { data, error } = await admin
      .from("bookings")
      .select("reference")
      .eq("payment_status", "pending")
      .lt("payment_initiated_at", cutoff);
    if (error) {
      console.warn("Payment recheck lookup failed:", error.code ?? "unknown");
      return Response.json({ ok: false }, { status: 500 });
    }

    let checked = 0;
    let changed = 0;
    for (const row of (data ?? []) as { reference: string }[]) {
      const result = await getPaymentStatus(row.reference);
      if (!result.ok) continue;
      checked += 1;
      if (result.status !== "pending") changed += 1;
    }
    return Response.json({ ok: true, checked, changed });
  } catch (err) {
    console.warn("Payment recheck failed:", err instanceof Error ? err.message : "unknown");
    return Response.json({ ok: false }, { status: 500 });
  }
}
