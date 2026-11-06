"use client";

import { useActionState } from "react";
import type { Service } from "@/lib/types";
import { saveService } from "../actions";

export function ServiceForm({ service }: { service?: Service }) {
  const [result, action, pending] = useActionState(saveService, null);
  const key = service?.id ?? "new";

  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[1fr_9rem_6rem]">
      <input type="hidden" name="id" value={service?.id ?? ""} />
      <div>
        <label className="label" htmlFor={`name-${key}`}>
          Name
        </label>
        <input id={`name-${key}`} name="name" className="field" defaultValue={service?.name} required />
      </div>
      <div>
        <label className="label" htmlFor={`price-${key}`}>
          Price
        </label>
        <input
          id={`price-${key}`}
          name="price"
          type="number"
          min={0}
          step="any"
          className="field"
          defaultValue={service?.price}
          required
        />
      </div>
      <div>
        <label className="label" htmlFor={`order-${key}`}>
          Order
        </label>
        <input
          id={`order-${key}`}
          name="sort_order"
          type="number"
          className="field"
          defaultValue={service?.sort_order ?? 0}
        />
      </div>
      <div className="sm:col-span-3">
        <label className="label" htmlFor={`desc-${key}`}>
          Description
        </label>
        <textarea
          id={`desc-${key}`}
          name="description"
          className="field min-h-16"
          maxLength={300}
          defaultValue={service?.description}
        />
      </div>
      <div className="sm:col-span-3">
        <label className="label" htmlFor={`expect-${key}`}>
          What to expect (one per line)
        </label>
        <textarea
          id={`expect-${key}`}
          name="expect"
          className="field min-h-24"
          placeholder={"We ask about pressure and areas to focus on\n60 minutes on the table\nTea and quiet time after"}
          defaultValue={service?.expect?.join("\n")}
        />
      </div>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-3">
        <label className="flex items-center gap-2 text-sm text-forest-800">
          <input
            type="checkbox"
            name="active"
            defaultChecked={service?.active ?? true}
            className="h-4 w-4 accent-forest-700"
          />
          Bookable online
        </label>
        <button type="submit" className="btn-primary btn-sm" disabled={pending}>
          {pending ? "Saving…" : service ? "Save" : "Add service"}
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
