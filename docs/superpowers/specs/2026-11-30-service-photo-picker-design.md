# Service photo picker — design

## Intent

On the dashboard’s **Services & prices** page, the owner should choose which existing spa photo appears for a treatment, both when adding a new service and when editing an existing one. No file upload is wanted — just a selection, like the Packages page already has.

## Goals

- Add a **Photo** dropdown with a small preview to the “Add a service” form and to every existing service form on that page.
- Save the chosen photo path on the service row.
- Use the chosen photo everywhere a treatment image appears: home menu, booking wizard, booking sidebar, treatment strip and the guest booking page.
- Keep the current name-based photo as a fallback for any service with no photo chosen.

## Non-goals

- No file upload, Supabase Storage bucket, drag-and-drop or image cropping.
- No gallery / multiple photos per service.
- No changes to the Packages page or package photos.

## Constraints

- Only the owner can edit services (`requireOwner()` and existing RLS).
- Use the pictures already in `public/images/`; a short, labelled curated list is safer than a free-text path.
- Next.js `Image` needs a real path; the picker must not allow arbitrary strings.
- The payment work is paused; this change should be committable on its own.

## Approaches

1. **Curated dropdown of existing spa photos** (chosen): mirror the Packages picker, save `services.image`, and prefer it in `serviceImage()`. Small, familiar, no storage setup. Limit: only the listed photos can be used.
2. **Free-text image path**: flexible, but typos and missing files show broken images. Rejected.
3. **Real file upload to Supabase Storage**: allows brand-new photos, but needs a bucket, policies, size/type validation and image optimisation. More than was asked for; rejected for now.

## How it will be built

- Migration `0015_service_photos.sql`: `alter table public.services add column if not exists image text not null default '';` plus a small read-only `get_public_booking_image(p_reference text)` RPC so the guest booking page can read the saved image without touching the payment migration’s version of `get_public_booking`.
- A shared labelled photo list in `src/lib/service-images.ts` (reusing the existing spa photos), with `serviceImage(name, image?)` preferring the saved image.
- `Service` type gains `image: string`; `serviceSchema` validates the submitted path against the curated list.
- `ServiceForm` gets a `Photo` select + preview above the active checkbox, using the same visual pattern as `PackageForm`.
- All current `serviceImage(name)` call sites pass the service’s saved image when they have the service row. The guest booking page reads `service_image` from `get_public_booking`.
- Tests cover: saved image wins, blank falls back by name, unknown path is rejected.

## Left to the builder

- Exact photo labels and order in the dropdown.
- Whether the preview is 64px (like Packages) or slightly larger; default 64px.
