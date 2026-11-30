"use client";

import Image from "next/image";
import { Upload } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { SERVICE_PHOTOS, isUploadedPhoto, serviceImage, servicePhoto } from "@/lib/service-images";
import type { Service } from "@/lib/types";
import { saveService, uploadServicePhoto } from "../actions";

export function ServiceForm({ service }: { service?: Service }) {
  const [result, action, pending] = useActionState(saveService, null);
  const [photo, setPhoto] = useState(servicePhoto(service?.image));
  const [uploadError, setUploadError] = useState("");
  const [uploading, startUpload] = useTransition();
  const key = service?.id ?? "new";
  const preview = photo || serviceImage(service?.name ?? "");

  function upload(file: File) {
    const data = new FormData();
    data.set("id", service?.id ?? "");
    data.set("photo", file);
    setUploadError("");
    startUpload(async () => {
      const res = await uploadServicePhoto(data);
      if (res.ok) setPhoto(res.url);
      else setUploadError(res.error);
    });
  }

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
            onChange={(e) => setPhoto(servicePhoto(e.target.value))}
          >
            <option value="">Use suggested photo</option>
            {SERVICE_PHOTOS.map((p) => (
              <option key={p.src} value={p.src}>
                {p.label}
              </option>
            ))}
            {isUploadedPhoto(photo) && <option value={photo}>Uploaded photo</option>}
          </select>
          <label className="btn-outline btn-sm mt-2 inline-flex cursor-pointer items-center gap-2">
            <Upload className="h-4 w-4" aria-hidden="true" />
            {uploading ? "Uploading…" : "Upload from phone"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={uploading || pending}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) upload(file);
                e.target.value = "";
              }}
            />
          </label>
          {uploadError && (
            <p role="alert" className="mt-2 text-xs text-red-700">
              {uploadError}
            </p>
          )}
        </div>
        <Image
          src={preview}
          alt=""
          width={64}
          height={64}
          className="h-[2.65rem] w-16 rounded-lg object-cover"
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
