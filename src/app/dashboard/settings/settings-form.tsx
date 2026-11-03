"use client";

import { useActionState } from "react";
import { formatHour } from "@/lib/time";
import type { Settings } from "@/lib/types";
import { saveSettings } from "../actions";

const HOURS = Array.from({ length: 25 }, (_, h) => h);

export function SettingsForm({ settings }: { settings: Settings }) {
  const [result, action, pending] = useActionState(saveSettings, null);

  return (
    <form action={action} className="space-y-6">
      <section className="card grid gap-4 p-6 sm:grid-cols-2">
        <h2 className="font-display text-xl text-forest-900 sm:col-span-2">Spa details</h2>
        <Field label="Spa name" name="spa_name" defaultValue={settings.spa_name} required />
        <Field label="Tagline" name="tagline" defaultValue={settings.tagline} />
        <Field label="Phone" name="phone" type="tel" defaultValue={settings.phone} />
        <Field label="Second phone" name="phone_alt" type="tel" defaultValue={settings.phone_alt} />
        <Field label="Email" name="email" type="email" defaultValue={settings.email} />
        <Field
          label="WhatsApp number"
          hint="Shown as a WhatsApp button on every page."
          name="whatsapp"
          type="tel"
          defaultValue={settings.whatsapp}
        />
        <div className="sm:col-span-2">
          <Field label="Address" name="address" defaultValue={settings.address} />
        </div>
        <div className="sm:col-span-2">
          <Field
            label="Map search"
            hint="What to search on Google Maps, e.g. the spa's name and street. Leave empty to use the address."
            name="map_query"
            defaultValue={settings.map_query}
          />
        </div>
        <div className="sm:col-span-2">
          <Field
            label="Directions"
            hint="Shown under the map on the Location page, e.g. a landmark or which floor. Leave empty to hide it."
            name="directions"
            maxLength={300}
            defaultValue={settings.directions}
          />
        </div>
        <Field
          label="Instagram page"
          hint="Full link. Leave empty to hide it from the site."
          name="instagram"
          type="url"
          placeholder="https://www.instagram.com/..."
          defaultValue={settings.instagram}
        />
        <Field
          label="TikTok page"
          hint="Full link. Leave empty to hide it from the site."
          name="tiktok"
          type="url"
          placeholder="https://www.tiktok.com/@..."
          defaultValue={settings.tiktok}
        />
        <div className="sm:col-span-2">
          <label className="label" htmlFor="about">
            About us story
          </label>
          <textarea id="about" name="about" maxLength={2000} className="field min-h-32" defaultValue={settings.about} />
        </div>
      </section>

      <section className="card grid gap-4 p-6 sm:grid-cols-2">
        <h2 className="font-display text-xl text-forest-900 sm:col-span-2">Bookings</h2>
        <div>
          <label className="label" htmlFor="open_hour">
            Opens
          </label>
          <select id="open_hour" name="open_hour" className="field" defaultValue={settings.open_hour}>
            {HOURS.slice(0, 24).map((h) => (
              <option key={h} value={h}>
                {formatHour(h)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="close_hour">
            Closes
          </label>
          <select id="close_hour" name="close_hour" className="field" defaultValue={settings.close_hour}>
            {HOURS.slice(1).map((h) => (
              <option key={h} value={h}>
                {h === 24 ? "Midnight" : formatHour(h)}
              </option>
            ))}
          </select>
        </div>
        <Field
          label="Guests at the same time"
          hint="How many guests can be booked for the same hour. Elara has one room with two beds, so 2."
          name="capacity"
          type="number"
          min={1}
          max={50}
          defaultValue={settings.capacity}
          required
        />
        <Field
          label="Book up to (days ahead)"
          name="max_days_ahead"
          type="number"
          min={1}
          max={365}
          defaultValue={settings.max_days_ahead}
          required
        />
        <p className="text-xs text-stone-500 sm:col-span-2">
          Timezone: {settings.timezone} · Currency: {settings.currency}. Changes to hours or beds apply
          to new bookings; existing appointments are kept.
        </p>
      </section>

      <div className="flex items-center gap-4">
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Saving…" : "Save settings"}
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

function Field({
  label,
  hint,
  ...input
}: { label: string; hint?: string; name: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label className="label" htmlFor={input.name}>
        {label}
      </label>
      <input id={input.name} className="field" {...input} />
      {hint && <p className="mt-1 text-xs text-stone-500">{hint}</p>}
    </div>
  );
}
