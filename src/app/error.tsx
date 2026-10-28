"use client";

import Link from "next/link";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const notConfigured =
    error.message.includes("Supabase is not configured") || error.message.includes("schema cache");
  return (
    <div className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center px-5 py-24 text-center">
      <p className="eyebrow">Something went wrong</p>
      <h1 className="mt-3 font-display text-4xl text-forest-900">
        {notConfigured ? "Almost ready" : "We couldn't load this page"}
      </h1>
      <p className="mt-3 text-stone-600">
        {notConfigured
          ? "The booking system's database isn't set up yet. Add the Supabase keys to .env.local and run supabase/migrations/0001_init.sql in the Supabase SQL Editor."
          : "Please try again in a moment. If it keeps happening, call the spa directly."}
      </p>
      <div className="mt-8 flex gap-3">
        <button className="btn-primary" onClick={reset}>
          Try again
        </button>
        <Link href="/" className="btn-outline">
          Home
        </Link>
      </div>
    </div>
  );
}
