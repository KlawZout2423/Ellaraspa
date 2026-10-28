import type { Metadata } from "next";
import Link from "next/link";
import { Reveal } from "@/components/motion";
import { Star } from "lucide-react";
import { PageHeader, PanelSkeleton } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/time";

export const metadata: Metadata = { title: "Feedback" };

type Row = {
  id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  bookings: { id: string; customer_name: string; service_name: string; start_at: string } | null;
};

export default function FeedbackPage() {
  return (
    <>
      <PageHeader title="Guest feedback" description="Ratings left by guests after a completed visit." />
      <div className="p-5 sm:p-8">
        <Reveal fallback={<PanelSkeleton className="h-96" />}>
          <FeedbackList />
        </Reveal>
      </div>
    </>
  );
}

async function FeedbackList() {
  await requireStaff();
  const supabase = await createClient();
  const [{ data, error }, settings] = await Promise.all([
    supabase
      .from("feedback")
      .select("id, rating, comment, created_at, bookings(id, customer_name, service_name, start_at)")
      .order("created_at", { ascending: false })
      .limit(200),
    getSettings(),
  ]);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as Row[];

  if (rows.length === 0) {
    return (
      <p className="card p-10 text-center text-stone-500">
        No feedback yet. Guests can rate their visit once a booking is marked <strong>Completed</strong>.
      </p>
    );
  }

  const average = rows.reduce((sum, r) => sum + r.rating, 0) / rows.length;
  const counts = [5, 4, 3, 2, 1].map((n) => [n, rows.filter((r) => r.rating === n).length] as const);

  return (
    <div className="grid gap-6 lg:grid-cols-[18rem_1fr] lg:items-start">
      <div className="card p-6">
        <p className="text-xs tracking-wide text-stone-500 uppercase">Average rating</p>
        <p className="mt-2 flex items-center gap-2 font-display text-5xl text-forest-900">
          {average.toFixed(1)}
          <Star className="h-8 w-8 fill-gold-400 text-gold-500" aria-hidden="true" />
        </p>
        <p className="text-sm text-stone-500">from {rows.length} review{rows.length === 1 ? "" : "s"}</p>
        <table className="mt-5 w-full text-sm">
          <tbody>
            {counts.map(([n, c]) => (
              <tr key={n}>
                <td className="w-8 py-1 text-stone-600">{n}★</td>
                <td className="py-1">
                  <div className="h-2 rounded-full bg-cream-100">
                    <div className="draw h-full origin-left rounded-full bg-gold-500" style={{ width: `${(c / rows.length) * 100}%` }} />
                  </div>
                </td>
                <td className="w-8 py-1 text-right tabular-nums">{c}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="space-y-4">
        {rows.map((r) => (
          <li key={r.id} className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex" aria-label={`${r.rating} out of 5 stars`}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star
                    key={n}
                    className={`h-5 w-5 ${n <= r.rating ? "fill-gold-400 text-gold-500" : "text-cream-300"}`}
                    aria-hidden="true"
                  />
                ))}
              </span>
              <span className="text-xs text-stone-500">{formatDate(r.created_at, settings.timezone, "short")}</span>
            </div>
            {r.comment && <p className="mt-3 whitespace-pre-line text-forest-900">{r.comment}</p>}
            {r.bookings && (
              <p className="mt-3 text-sm text-stone-500">
                <Link href={`/dashboard/bookings/${r.bookings.id}`} className="font-medium text-forest-800 hover:text-gold-600">
                  {r.bookings.customer_name}
                </Link>{" "}
                · {r.bookings.service_name} · {formatDate(r.bookings.start_at, settings.timezone, "short")}
              </p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
