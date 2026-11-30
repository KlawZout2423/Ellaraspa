"use client";

import Image from "next/image";
import { Upload } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { MAX_PHOTO_BYTES, PHOTO_TYPES } from "@/lib/photo-rules";
import { PACKAGE_PHOTOS, packagePhoto } from "@/lib/packages";
import { isUploadedPhoto } from "@/lib/service-images";
import type { Package } from "@/lib/types";
import { savePackage } from "../actions";

export function PackageForm({ pkg }: { pkg?: Package }) {
  const [result, action, pending] = useActionState(savePackage, null);
  const [photo, setPhoto] = useState(packagePhoto(pkg?.image ?? ""));
  const [previewUrl, setPreviewUrl] = useState("");
  const [uploadError, setUploadError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const key = pkg?.id ?? "new";
  const preview = previewUrl || photo || PACKAGE_PHOTOS[0].src;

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
            onChange={(e) => {
              setPhoto(e.target.value ? packagePhoto(e.target.value) : "");
              clearFile();
            }}
          >
            <option value="">Use suggested photo</option>
            {PACKAGE_PHOTOS.map((p) => (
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
              New photo ready — it will be saved when you click {pkg ? "Save" : "Add package"}.
            </p>
          )}
          {uploadError && (
            <p role="alert" className="mt-2 text-xs text-red-700">
              {uploadError}
            </p>
          )}
        </div>
        <Image src={preview} alt="" width={64} height={64} className="h-16 w-16 rounded-lg object-cover" />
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
