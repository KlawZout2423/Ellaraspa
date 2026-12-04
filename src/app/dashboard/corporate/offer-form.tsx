"use client";

import { useActionState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import type { CorporateOffer } from "@/lib/types";
import { saveCorporateOffer, setCorporateOfferActive } from "../actions";

function dateInputValue(iso: string | null | undefined): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

export function CorporateOfferForm({
  offer,
  currency,
}: {
  offer?: CorporateOffer;
  currency: string;
}) {
  const [result, action, pending] = useActionState(saveCorporateOffer, null);
  const [toggling, startToggle] = useTransition();
  const key = offer?.id ?? "new";

  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      {offer && <input type="hidden" name="id" value={offer.id} />}
      <div>
        <label className="label" htmlFor={`company-${key}`}>
          Company name
        </label>
        <input
          id={`company-${key}`}
          name="company_name"
          className="field"
          placeholder="e.g. Volta River Authority"
          defaultValue={offer?.company_name}
          required
        />
      </div>
      <div>
        <label className="label" htmlFor={`code-${key}`}>
          Discount code
        </label>
        <input
          id={`code-${key}`}
          name="code"
          className="field font-mono uppercase"
          placeholder="e.g. VRA20"
          defaultValue={offer?.code}
          required
        />
      </div>
      <div>
        <label className="label" htmlFor={`type-${key}`}>
          Discount type
        </label>
        <select
          id={`type-${key}`}
          name="discount_type"
          className="field"
          defaultValue={offer?.discount_type ?? "percent"}
        >
          <option value="percent">Percentage (%)</option>
          <option value="fixed">Fixed amount ({currency})</option>
        </select>
      </div>
      <div>
        <label className="label" htmlFor={`value-${key}`}>
          Value
        </label>
        <input
          id={`value-${key}`}
          name="discount_value"
          type="number"
          min="0.01"
          step="0.01"
          className="field"
          placeholder="15"
          defaultValue={offer?.discount_value}
          required
        />
      </div>
      <div>
        <label className="label" htmlFor={`max-${key}`}>
          Max redemptions (optional)
        </label>
        <input
          id={`max-${key}`}
          name="max_redemptions"
          type="number"
          min="1"
          step="1"
          className="field"
          placeholder="Unlimited"
          defaultValue={offer?.max_redemptions ?? ""}
        />
      </div>
      <div>
        <label className="label" htmlFor={`expires-${key}`}>
          Expires on (optional)
        </label>
        <input
          id={`expires-${key}`}
          name="expires_at"
          type="date"
          className="field"
          defaultValue={dateInputValue(offer?.expires_at)}
        />
      </div>
      {offer && (
        <label className="flex min-h-10 items-center gap-2 text-sm text-forest-900 sm:col-span-2">
          <input
            type="checkbox"
            name="active"
            defaultChecked={offer.active}
            className="h-4 w-4 accent-forest-800"
          />
          Active (guests can apply this code)
        </label>
      )}
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button type="submit" className="btn-primary btn-sm" disabled={pending || toggling}>
          {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {offer ? "Save changes" : "Create offer"}
        </button>
        {offer && (
          <button
            type="button"
            className="btn-outline btn-sm"
            disabled={pending || toggling}
            onClick={() => startToggle(() => void setCorporateOfferActive(offer.id, !offer.active))}
          >
            {offer.active ? "Deactivate" : "Reactivate"}
          </button>
        )}
        {result && (
          <p role="status" className={`text-sm ${result.ok ? "text-forest-800" : "text-red-700"}`}>
            {result.ok ? result.message : result.error}
          </p>
        )}
      </div>
    </form>
  );
}
