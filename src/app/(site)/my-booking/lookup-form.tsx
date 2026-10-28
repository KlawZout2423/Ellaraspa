"use client";

import { useActionState } from "react";
import { Hash, Phone, Search } from "lucide-react";
import { findBooking } from "./actions";

export function LookupForm() {
  const [state, action, pending] = useActionState(findBooking, null);
  return (
    <form action={action} className="space-y-5">
      <div>
        <label className="label" htmlFor="reference">
          Booking reference
        </label>
        <div className="relative">
          <Hash className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-stone-400" aria-hidden="true" />
          <input
            id="reference"
            name="reference"
            required
            autoCapitalize="characters"
            autoComplete="off"
            placeholder="EL-7KQ2M9XA"
            className="field py-3.5 pl-11 font-mono text-base tracking-wider uppercase"
          />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="phone">
          Phone number you booked with
        </label>
        <div className="relative">
          <Phone className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-stone-400" aria-hidden="true" />
          <input
            id="phone"
            name="phone"
            type="tel"
            required
            autoComplete="tel"
            placeholder="080 1234 5678"
            className="field py-3.5 pl-11 text-base"
          />
        </div>
      </div>
      {state?.error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {state.error}
        </p>
      )}
      <button type="submit" className="btn-primary w-full py-4 text-base" disabled={pending}>
        <Search className="h-5 w-5" aria-hidden="true" />
        {pending ? "Looking…" : "Find my booking"}
      </button>
    </form>
  );
}
