"use client";

import Image from "next/image";
import { Upload } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { MAX_PHOTO_BYTES, PHOTO_TYPES } from "@/lib/photo-rules";
import { SERVICE_PHOTOS, isUploadedPhoto, serviceImage, servicePhoto } from "@/lib/service-images";
import type { Service } from "@/lib/types";
import { saveService } from "../actions";

export function ServiceForm({ service }: { service?: Service }) {
  const [result, action, pending] = useActionState(saveService, null);
  const [photo, setPhoto] = useState(servicePhoto(service?.image));
  const [previewUrl, setPreviewUrl] = useState("");
  const [uploadError, setUploadError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const key = service?.id ?? "new";
  const preview = previewUrl || photo || serviceImage(service?.name ?? "");

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function clearFile() {
    setPreviewUrl("");
    setUploadError("");
    if (fileRef.current) fileRef.current.value = "";
  }

  function choose(file: File) {
    if (!PHOTO_TYPES[file.type] || file.size === 0) {
      setUploadError("Use a JPG, PNG or WebP photo from your phone.");
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setUploadError("Please choose a photo under 5 MB.");
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    setUploadError("");
    setPreviewUrl(URL.createObjectURL(file));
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
            onChange={(e) => {
              setPhoto(servicePhoto(e.target.value));
              clearFile();
            }}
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
            Upload from phone
            <input
              ref={fileRef}
              type="file"
              name="photo"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={pending}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) choose(file);
                else clearFile();
              }}
            />
          </label>
          {previewUrl && (
            <button type="button" className="ml-2 text-xs text-forest-700 underline" onClick={clearFile}>
              Clear new photo
            </button>
          )}
          {previewUrl && (
            <p className="mt-1 text-xs text-stone-500">
              New photo ready — it will be saved when you click {service ? "Save" : "Add service"}.
            </p>
          )}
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
          className="h-16 w-16 rounded-lg object-cover"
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
