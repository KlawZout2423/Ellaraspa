"use client";

import { useActionState, useState, useTransition } from "react";
import { roleChangePrompt } from "@/lib/staff-rules";
import type { ActionResult, Profile } from "@/lib/types";
import { addStaff, updateStaff } from "../actions";

export function AddStaffForm() {
  const [result, action, pending] = useActionState(addStaff, null);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      <div>
        <label className="label" htmlFor="full_name">
          Name
        </label>
        <input id="full_name" name="full_name" className="field" required />
      </div>
      <div>
        <label className="label" htmlFor="email">
          Email
        </label>
        <input id="email" name="email" type="email" className="field" required />
      </div>
      <div>
        <label className="label" htmlFor="password">
          Temporary password
        </label>
        <input id="password" name="password" type="text" minLength={8} className="field" required />
      </div>
      <div>
        <label className="label" htmlFor="role">
          Role
        </label>
        <select id="role" name="role" className="field" defaultValue="receptionist">
          <option value="receptionist">Receptionist</option>
          <option value="owner">Owner</option>
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
        <button type="submit" className="btn-primary btn-sm" disabled={pending}>
          {pending ? "Creating…" : "Create account"}
        </button>
        {result &&
          (result.ok ? (
            <span className="text-sm text-forest-700">{result.message}</span>
          ) : (
            <span role="alert" className="text-sm text-red-700">
              {result.error}
            </span>
          ))}
      </div>
    </form>
  );
}

export function StaffRowControls({ profile }: { profile: Profile }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);

  function apply(changes: Parameters<typeof updateStaff>[1], confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    start(async () => setResult(await updateStaff(profile.id, changes)));
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <select
        className="field w-auto py-1.5"
        value={profile.role}
        disabled={pending}
        onChange={(e) => {
          const role = e.target.value as Profile["role"];
          apply({ role }, roleChangePrompt(profile.full_name, role));
        }}
        aria-label={`Role for ${profile.full_name}`}
      >
        <option value="receptionist">Receptionist</option>
        <option value="owner">Owner</option>
      </select>
      {profile.active ? (
        <button
          className="btn btn-sm border border-red-200 text-red-700 hover:bg-red-50"
          disabled={pending}
          onClick={() => apply({ active: false }, `Remove dashboard access for ${profile.full_name}?`)}
        >
          Deactivate
        </button>
      ) : (
        <button className="btn-outline btn-sm" disabled={pending} onClick={() => apply({ active: true })}>
          Reactivate
        </button>
      )}
      {result && !result.ok && (
        <span role="alert" className="w-full text-right text-xs text-red-700">
          {result.error}
        </span>
      )}
    </div>
  );
}
