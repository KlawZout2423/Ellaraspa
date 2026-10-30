import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { LeafMark, Logo } from "@/components/logo";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Staff login", robots: { index: false } };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <div className="relative isolate flex flex-1 flex-col overflow-hidden bg-forest-900 px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-6">
      <div
        aria-hidden="true"
        className="ambient-glow absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_left,rgba(74,122,91,0.5),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(201,169,110,0.22),transparent_50%)]"
      />
      <LeafMark className="float-gentle pointer-events-none absolute -right-20 -bottom-28 -z-10 h-[30rem] w-[30rem] text-gold-400/5" />

      <Link
        href="/"
        className="inline-flex w-fit items-center gap-2 rounded-full px-3 py-2 text-sm text-cream-100/80 transition-colors hover:bg-cream-50/10 hover:text-cream-50 focus-visible:bg-cream-50/10 focus-visible:text-cream-50 focus-visible:outline-none"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to site
      </Link>

      <div className="page-enter flex flex-1 items-center justify-center py-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex flex-col items-center gap-3 text-center">
            <Link href="/" aria-label="Elara home">
              <Logo light />
            </Link>
            <p className="eyebrow text-gold-300">Staff area</p>
          </div>
          <div className="card p-7 shadow-2xl shadow-forest-950/40 sm:p-8">
            <h1 className="font-display text-3xl text-forest-900">Welcome back</h1>
            <p className="mt-1 mb-6 text-sm text-stone-500">Sign in to manage bookings and the day&rsquo;s schedule.</p>
            <Suspense fallback={<LoginForm />}>
              <FormWithNext searchParams={searchParams} />
            </Suspense>
          </div>
          <p className="mt-6 text-center text-xs text-cream-100/60">
            Not staff?{" "}
            <Link href="/book" className="text-gold-300 underline-offset-4 hover:underline">
              Book a treatment
            </Link>{" "}
            or{" "}
            <Link href="/my-booking" className="text-gold-300 underline-offset-4 hover:underline">
              find your booking
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}

async function FormWithNext({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { next } = await searchParams;
  return <LoginForm next={typeof next === "string" ? next : undefined} />;
}
