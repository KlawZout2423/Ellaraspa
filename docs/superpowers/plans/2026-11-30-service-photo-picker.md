# Service photo picker implementation plan

> **For agentic workers:** Implement task by task. Steps use checkbox (`- [ ]`) syntax.

**Design:** `docs/superpowers/specs/2026-11-30-service-photo-picker-design.md`

**Goal:** On **Services & prices**, the owner picks an existing spa photo or uploads one from their phone for each treatment when adding or editing it. The site uses that photo instead of the name-based guess.

**Branch:** `feat/service-photo-upload`, from `feat/service-photo-picker`. The paused Hubtel payment files stay stashed and out of this commit.

## Global constraints

- Read the Next.js docs before writing code (`AGENTS.md`); relevant: `01-app/04-functions/revalidatePath.md`, `01-app/03-api-reference/04-functions/updateTag.md`.
- No new dependencies. Uploads go through Supabase Storage with the service-role client after an owner check.
- Only curated paths and URLs from our own `service-photos` bucket can be saved.
- Migrations must be safe to re-run.
- Testable logic stays in `src/lib/*.ts` with relative imports so `tests/*.test.mjs` can load it.

---

## Task 1: Migration and shared photo list

**Files:** `supabase/migrations/0015_service_photos.sql`, `src/lib/service-images.ts`, `src/lib/types.ts`, `src/lib/brand.ts`

- [ ] Add `image text not null default ''` to `public.services` (`add column if not exists`).
- [ ] Add read-only `security definer` function `get_public_booking_image(p_reference text)` returning the service image for a booking reference; grant to `anon`/`authenticated`, revoke from `public`. Do not touch `get_public_booking` (the paused payment migration owns that function).
- [ ] Export `SERVICE_PHOTOS`: labelled list of the existing photos in `public/images/` (reuse the ones already chosen by `serviceImage`, plus the candles fallback).
- [ ] Add `servicePhoto(value: string): string`: returns a listed path, or `""` for blank/unknown.
- [ ] Change `serviceImage(name: string, image?: string)` to prefer `servicePhoto(image)` and fall back to the existing name rules.
- [ ] Add `image: string` to `Service`; set `image: ""` in `ownerService()` in `src/lib/brand.ts`.

## Task 2: Save the chosen photo

**Files:** `src/app/dashboard/actions.ts`, `src/lib/service-rules.ts` if needed

- [ ] Add `image: z.string().default("").transform(servicePhoto)` to `serviceSchema` (put it next to `expectField`; `expectField` already lives in `package-rules.ts`).
- [ ] Keep `saveService` otherwise unchanged: owner check, `updateTag(SITE_TAGS.services)`, `revalidatePath("/", "layout")`.
- [ ] An unknown image path is silently reduced to `""` rather than breaking the form.

## Task 3: Photo selector on Services & prices

**Files:** `src/app/dashboard/services/service-form.tsx`

- [ ] Add a `Photo` select + 64px preview in both the Add form and each edit form, above the active checkbox, using `SERVICE_PHOTOS` and the Packages picker pattern.
- [ ] Use client state so the preview changes when the dropdown changes; include a “Use suggested photo” option with value `""`.
- [ ] Keep the existing grid layout tidy (`sm:col-span-3`).

## Task 4: Use the saved photo across the site

**Files:** `src/lib/menu.ts`, `src/components/booking/booking-wizard.tsx`, `src/components/booking/booking-side.tsx`, `src/components/booking/treatment-strip.tsx`, `src/app/(site)/page.tsx`, `src/app/(site)/book/[reference]/page.tsx`

- [ ] `menuItems()` passes `s.image` to `serviceImage(s.name, s.image)`.
- [ ] Booking wizard card, booking sidebar and treatment strip pass the service’s `image`.
- [ ] Home page `TreatmentPicker` services pass `s.image`.
- [ ] Guest booking page calls `get_public_booking_image` and uses the result for its hero image, falling back to `serviceImage(booking.service_name)` when blank.
- [ ] Nothing calls `serviceImage(name)` for a row where the saved image is available.

## Task 5: Tests and verification

**Files:** `tests/brand.test.mjs`, `tests/validation.test.mjs`

- [ ] Test: saved image wins; blank keeps name-based fallback; unknown path becomes `""`.
- [ ] Test: every `SERVICE_PHOTOS` path exists on disk.
- [ ] Update service validation test to include `image` and assert an unknown path is safe.
- [ ] Run `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`.
- [ ] Commit only the service-photo files with a normal commit message; leave the Hubtel payment files untracked.

---

## Task 6: Upload a photo from the phone gallery

**Files:** `supabase/migrations/0016_service_photo_uploads.sql`, `next.config.ts`, `src/lib/service-images.ts`, `src/app/dashboard/actions.ts`, `src/app/dashboard/services/service-form.tsx`, `tests/brand.test.mjs`, `tests/validation.test.mjs`

- [ ] Create the `service-photos` Storage bucket: public reads only, 5 MB limit, JPG/PNG/WebP; no anon/authenticated write policies.
- [ ] Allow `serverActions.bodySizeLimit: '8mb'` and `images.remotePatterns` for the spa’s Supabase Storage bucket.
- [ ] Accept uploaded bucket URLs in `servicePhoto()`; keep rejecting unknown/free-text URLs.
- [ ] Add `uploadServicePhoto(formData)` server action: owner check, file type/size validation, generated filename, service-role upload, save URL on the service when editing, `updateTag(SITE_TAGS.services)`.
- [ ] Add an **Upload from phone** file input beside the dropdown with a live preview and a clear error for wrong type/oversized files; works on both Add and Edit forms.
- [ ] Tests: uploaded bucket URL accepted; arbitrary URL rejected; file validation helper if extracted.
- [ ] Run `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`; commit only upload files, leaving Hubtel payment work stashed.
