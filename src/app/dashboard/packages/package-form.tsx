"use client";

import Image from "next/image";
import { useActionState, useState } from "react";
import { PACKAGE_PHOTOS, packagePhoto } from "@/lib/packages";
import type { Package } from "@/lib/types";
import { savePackage } from "../actions";

export function PackageForm({ pkg }: { pkg?: Package }) {
  const [result, action, pending] = useActionState(savePackage, null);
  const [photo, setPhoto] = useState(packagePhoto(pkg?.image ?? ""));
  const key = pkg?.id ?? "new";

  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[1fr_9rem_6rem]">
      <input type="hidden" name="id" value={pkg?.id ?? ""} />
      <div>
        <label className="label" htmlFor={`name-${key}`}>
          Name
        </label>
        <input id={`name-${key}`} name="name" className="field" defaultValue={pkg?.name} maxLength={80} required />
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
          defaultValue={pkg?.price}
          required
        />
      </div>
      <div>
        <label className="label" htmlFor={`order-${key}`}>
          Order
        </label>
        <input id={`order-${key}`} name="sort_order" type="number" className="field" defaultValue={pkg?.sort_order ?? 0} />
      </div>
      <div className="sm:col-span-3">
        <label className="label" htmlFor={`label-${key}`}>
          Short line on the card
        </label>
        <input
          id={`label-${key}`}
          name="label"
          className="field"
          maxLength={60}
          placeholder="For couples · 24 hours"
          defaultValue={pkg?.label}
        />
      </div>
      <div className="sm:col-span-3">
        <label className="label" htmlFor={`desc-${key}`}>
          What to expect
        </label>
        <textarea
          id={`desc-${key}`}
          name="description"
          className="field min-h-20"
          maxLength={600}
          defaultValue={pkg?.description}
        />
      </div>
      <div className="sm:col-span-3">
        <label className="label" htmlFor={`includes-${key}`}>
          What&apos;s included
        </label>
        <textarea
          id={`includes-${key}`}
          name="includes"
          className="field min-h-28"
          placeholder={"Massage\nBreakfast, lunch and supper"}
          defaultValue={pkg?.includes.join("\n")}
          required
        />
        <p className="mt-1 text-xs text-stone-500">One item per line.</p>
      </div>
      <div className="flex items-end gap-4 sm:col-span-3">
        <div className="flex-1">
          <label className="label" htmlFor={`image-${key}`}>
            Photo
          </label>
          <select
            id={`image-${key}`}
            name="image"
            className="field"
            value={photo}
            onChange={(e) => setPhoto(e.target.value)}
          >
            {PACKAGE_PHOTOS.map((p) => (
              <option key={p.src} value={p.src}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        <Image src={photo} alt="" width={64} height={64} className="h-[2.65rem] w-16 rounded-lg object-cover" />
      </div>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-3">
        <label className="flex items-center gap-2 text-sm text-forest-800">
          <input
            type="checkbox"
            name="active"
            defaultChecked={pkg?.active ?? true}
            className="h-4 w-4 accent-forest-700"
          />
          Show on the website
        </label>
        <button type="submit" className="btn-primary btn-sm" disabled={pending}>
          {pending ? "Saving…" : pkg ? "Save" : "Add package"}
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
