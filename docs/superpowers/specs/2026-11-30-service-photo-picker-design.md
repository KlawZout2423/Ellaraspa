# Service photo picker — design

## Intent

On the dashboard’s **Services & prices** page, the owner should choose which photo appears for a treatment, both when adding a new service and when editing an existing one. The owner can either pick one of the spa’s existing pictures or **upload a photo from their phone’s gallery**.

## Goals

- Add a **Photo** dropdown with a small preview to the “Add a service” form and to every existing service form on that page.
- Add an **Upload from phone** control beside the dropdown. It opens the device’s photo picker, uploads the file to a private-to-writes Supabase Storage bucket, previews it, and saves its public URL on the service row.
- Save the chosen photo path or uploaded URL on the service row.
- Use the chosen photo everywhere a treatment image appears: home menu, booking wizard, booking sidebar, treatment strip and the guest booking page.
- Keep the current name-based photo as a fallback for any service with no photo chosen.

## Non-goals

- No multiple-photo gallery per service, drag-and-drop, or cropping.
- No public write access to Storage: only the owner’s server action can upload.
- No changes to the Packages page or package photos.

## Constraints

- Only the owner can edit services (`requireOwner()` and existing RLS); uploads run through the service-role client after that check.
- Uploads are limited to JPG/PNG/WebP, 5 MB, with a generated filename. The bucket is public to read only.
- Next.js `Image` needs a real path; only curated paths and URLs from our own Storage bucket can be saved.
- The payment work is paused; this change should be committable on its own.

## Approaches

1. **Curated dropdown plus phone upload** (chosen): mirror the Packages picker, and add a server-side upload to Supabase Storage. The owner can reuse existing spa pictures or add a new one from their phone.
2. **Free-text image path**: flexible, but typos and missing files show broken images. Rejected.
3. **Upload only, no dropdown**: loses the quick existing-photo choice and makes every service depend on a phone upload. Rejected.

## How it will be built

- Migration `0015_service_photos.sql`: `alter table public.services add column if not exists image text not null default '';` plus a small read-only `get_public_booking_image(p_reference text)` RPC so the guest booking page can read the saved image without touching the payment migration’s version of `get_public_booking`.
- Migration `0016_service_photo_uploads.sql`: create the public-read `service-photos` Storage bucket with size/MIME limits and a read-only policy.
- A shared labelled photo list in `src/lib/service-images.ts`, with `serviceImage(name, image?)` preferring the saved curated path or uploaded URL.
- `Service` type gains `image: string`; `serviceSchema` accepts curated paths and URLs from our own Storage bucket only.
- `ServiceForm` gets a `Photo` select, an **Upload from phone** file input and a preview above the active checkbox.
- All current `serviceImage(name)` call sites pass the service’s saved image when they have the service row. The guest booking page reads `service_image` from `get_public_booking`.
- `uploadServicePhoto(formData)` validates the owner, file type and size, uploads to Storage with the service-role client, and saves the URL on the service when editing.
- Tests cover: saved image wins, blank falls back by name, unknown path is rejected, uploaded Storage URL is accepted.

## Left to the builder

- Exact photo labels and order in the dropdown.
- Whether the preview is 64px (like Packages) or slightly larger; default 64px.
