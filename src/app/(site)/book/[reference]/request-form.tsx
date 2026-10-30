"use client";

import { useActionState } from "react";
import { requestBookingChange } from "../../my-booking/actions";

export function RequestForm({ reference }: { reference: string }) {
  const [state, action, pending] = useActionState(requestBookingChange, null);

  if (state?.ok) {
    return (
      <p className="value-in rounded-xl bg-white p-4 text-sm text-forest-900">
        We&apos;ve received your request and will contact you soon. Your booking stays as it is until then.
      </p>
    );
  }

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="reference" value={reference} />
      <textarea
        name="message"
        maxLength={500}
        className="field min-h-20"
        placeholder="Which day or time would suit you? (optional)"
        aria-label="Message to the spa"
      />
      {state && !state.ok && (
        <p role="alert" className="text-sm text-red-700">
          {state.error}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="submit" name="kind" value="change" className="btn-outline" disabled={pending}>
          Ask to change the time
        </button>
        <button
          type="submit"
          name="kind"
          value="cancel"
          className="btn border border-red-200 text-red-700 hover:bg-red-50"
          disabled={pending}
        >
          Ask to cancel
        </button>
      </div>
    </form>
  );
}
