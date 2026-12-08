"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { servicesSwitchState } from "@/lib/service-switch";
import type { ActionResult, Service } from "@/lib/types";
import { setAllServicesActive } from "../actions";

/**
 * A single switch for a day with no work. One click hides every treatment from
 * the website; another brings them all back. Existing bookings are never changed.
 */
export function AllServicesSwitch({ services }: { services: Pick<Service, "active">[] }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  const { anyActive, label, status } = servicesSwitchState(services);

  return (
    <section className="card flex flex-wrap items-center justify-between gap-4 border-gold-300 p-6 xl:col-span-2">
      <div>
        <h2 className="font-display text-xl text-forest-900">Online booking</h2>
        <p className="mt-1 text-sm text-stone-600">{status}</p>
        <p className="mt-1 text-xs text-stone-500">
          Use this when the spa is closed for the day. Existing bookings are kept.
        </p>
        {result && (
          <p role="status" className={`mt-1 text-sm ${result.ok ? "text-forest-700" : "text-red-700"}`}>
            {result.ok ? result.message : result.error}
          </p>
        )}
      </div>
      <button
        type="button"
        className={
          anyActive
            ? "btn btn-sm border border-red-200 text-red-700 hover:bg-red-50"
            : "btn-primary btn-sm"
        }
        disabled={pending || services.length === 0}
        onClick={() => start(async () => setResult(await setAllServicesActive(!anyActive)))}
      >
        {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        {pending ? "Saving…" : label}
      </button>
    </section>
  );
}
