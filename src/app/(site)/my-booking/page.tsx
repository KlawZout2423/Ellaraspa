import type { Metadata } from "next";
import { CalendarCheck } from "lucide-react";
import { LookupForm } from "./lookup-form";

export const metadata: Metadata = {
  title: "My booking",
  description: "Check the status of your Elara Spa booking.",
};

export default function MyBookingPage() {
  return (
    <div className="mx-auto max-w-md px-5 py-16">
      <div className="rise-in text-center">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-forest-800 text-gold-300">
          <CalendarCheck className="h-8 w-8" aria-hidden="true" />
        </span>
        <h1 className="mt-5 font-display text-4xl text-forest-900">Check my booking</h1>
        <p className="mt-2 text-stone-600">
          Your reference is on your confirmation page and starts with EL-.
        </p>
      </div>
      <div className="rise-in card mt-8 p-6 [animation-delay:150ms] sm:p-8">
        <LookupForm />
      </div>
    </div>
  );
}
