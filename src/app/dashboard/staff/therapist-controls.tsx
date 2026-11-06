"use client";

import { useActionState, useState, useTransition } from "react";
import type { ActionResult, Therapist } from "@/lib/types";
import { addTherapist, updateTherapist } from "../actions";

export function AddTherapistForm() {
  const [result, action, pending] = useActionState(addTherapist, null);
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <div className="min-w-56 flex-1">
        <label className="label" htmlFor="therapist_name">
          Name
        </label>
        <input id="therapist_name" name="full_name" className="field" minLength={2} maxLength={100} required />
      </div>
      <button type="submit" className="btn-primary btn-sm" disabled={pending}>
        {pending ? "Adding…" : "Add therapist"}
      </button>
      {result &&
        (result.ok ? (
          <span className="w-full text-sm text-forest-700">{result.message}</span>
        ) : (
          <span role="alert" className="w-full text-sm text-red-700">
            {result.error}
          </span>
        ))}
    </form>
  );
}

export function TherapistRowControls({ therapist }: { therapist: Therapist }) {
  const [pending, start] = useTransition();
  const [name, setName] = useState(therapist.full_name);
  const [result, setResult] = useState<ActionResult | null>(null);
  const renamed = name.trim() !== therapist.full_name;

  function apply(changes: Parameters<typeof updateTherapist>[1], confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    start(async () => setResult(await updateTherapist(therapist.id, changes)));
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <input
        className="field w-44 py-1.5"
        value={name}
        onChange={(e) => setName(e.target.value)}
        disabled={pending}
        aria-label={`Name for ${therapist.full_name}`}
        maxLength={100}
      />
      {renamed && (
        <button className="btn-outline btn-sm" disabled={pending} onClick={() => apply({ full_name: name })}>
          Save name
        </button>
      )}
      {therapist.active ? (
        <button
          className="btn btn-sm border border-red-200 text-red-700 hover:bg-red-50"
          disabled={pending}
          onClick={() =>
            apply(
              { active: false },
              `Switch off ${therapist.full_name}? They'll disappear from the picker. Past sessions keep their name.`,
            )
          }
        >
          Switch off
        </button>
      ) : (
        <button className="btn-outline btn-sm" disabled={pending} onClick={() => apply({ active: true })}>
          Switch on
        </button>
      )}
      {result &&
        (result.ok ? (
          result.message && <span className="w-full text-right text-xs text-forest-700">{result.message}</span>
        ) : (
          <span role="alert" className="w-full text-right text-xs text-red-700">
            {result.error}
          </span>
        ))}
    </div>
  );
}
