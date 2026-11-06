"use client";

import { useActionState } from "react";
import type { BonusTargets } from "@/lib/types";
import { saveBonusTargets } from "../actions";

/** The owner's monthly bonus targets. Blank means no target. */
export function TargetsForm({ targets }: { targets: BonusTargets }) {
  const [result, action, pending] = useActionState(saveBonusTargets, null);
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <div>
        <label className="label" htmlFor="sessions_per_month">
          Sessions a month
        </label>
        <input
          id="sessions_per_month"
          name="sessions_per_month"
          type="number"
          min={1}
          max={999}
          className="field w-36"
          placeholder="No target"
          defaultValue={targets.sessions_per_month ?? ""}
        />
      </div>
      <div>
        <label className="label" htmlFor="days_per_month">
          Days a month
        </label>
        <input
          id="days_per_month"
          name="days_per_month"
          type="number"
          min={1}
          max={31}
          className="field w-36"
          placeholder="No target"
          defaultValue={targets.days_per_month ?? ""}
        />
      </div>
      <button type="submit" className="btn-outline btn-sm" disabled={pending}>
        {pending ? "Saving…" : "Save targets"}
      </button>
      {result &&
        (result.ok ? (
          <span className="text-sm text-forest-700">{result.message}</span>
        ) : (
          <span role="alert" className="text-sm text-red-700">
            {result.error}
          </span>
        ))}
    </form>
  );
}
