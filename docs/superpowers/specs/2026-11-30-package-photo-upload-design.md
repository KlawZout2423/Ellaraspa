# Package photo upload — design

## Intent

On the dashboard’s **Packages** page, the owner should be able to choose an existing spa photo or upload a photo from their phone, the same way treatments already work. While doing this, fix the error where clearing a newly chosen photo and saving shows “That photo is empty. Please choose another.”

## Goals

- Add an **Upload from phone** control and live preview beside the existing Photo dropdown on every Add/Edit package form.
- Accept JPG, PNG and WebP photos up to 5 MB, validate the file’s magic bytes, and save the uploaded public URL on the package when **Save** / **Add package** is clicked.
- Let the owner go back to the suggested built-in photo with a “Use suggested photo” option; saving that option must not be blocked by the empty file input.
- Reject arbitrary URLs and keep the existing built-in photo as the fallback for unknown or blank values.
- Delete a superseded uploaded blob only after the new package row saves successfully; abandoned forms leave no public blobs behind.
- Ignore empty file inputs in both the service and package save actions so clearing works everywhere.

## Non-goals

- No new database column: `public.packages.image` already exists.
- No new Storage bucket: reuse the public-read `service-photos` bucket from migration `0016_service_photo_uploads.sql`.
- No new migration, dependency, multi-photo gallery, drag-and-drop, cropping, or package-specific guest RPC.

## Constraints

- Only the owner may edit packages or upload files; the upload/write path uses the service-role client after that check.
- Only curated built-in paths and URLs from this spa’s own Supabase Storage host may be stored.
- `next.config.ts` already allows the Supabase image host and server actions already allow 8 MB bodies; no config change is expected.
- Uploaded package photos still require `0016_service_photo_uploads.sql` to have been applied in Supabase. Built-in dropdown photos keep working without it.
- No new booking status or payment changes.

## Approaches

1. **Reuse `service-photos` with shared validation** — chosen. It adds no migration, matches the service form exactly, and lets one small helper handle empty-file detection, uploads, and cleanup. The bucket name is service-oriented, but the contents are public spa photos and object names can be prefixed by kind.
2. **Create a separate `package-photos` bucket** — rejected. It would need another migration, remote image config, and duplicate validation rules without changing what the owner sees.
3. **Remove the file input client-side until a file is chosen** — rejected as the only fix. It hides the empty submission but leaves the server action fragile; the server must ignore empty files regardless of what the browser sends.

## How it will be built

- `src/lib/photo-rules.ts`: add a small testable helper that returns true only for a real chosen photo file (non-empty, allowed declared type). Keep magic-byte validation in the upload path.
- `src/lib/packages.ts`: `packagePhoto()` accepts a curated path or an uploaded URL from our own bucket via `isUploadedPhoto()`; unknown or blank values keep falling back to the first built-in photo.
- `src/lib/package-rules.ts`: keep `image: z.string().default("").transform(packagePhoto)`, so the blank “Use suggested photo” option is safe.
- `src/app/dashboard/actions.ts`: rename the shared upload/remove helpers away from service-specific names, reuse them for packages with a package-prefixed object name, and add the same save-time upload, failure cleanup, and superseded-blob cleanup used by `saveService`. Skip empty `File` entries in both `saveService` and `savePackage`.
- `src/app/dashboard/packages/package-form.tsx`: mirror `ServiceForm` state for dropdown selection, file preview, “Clear new photo”, “New photo ready” copy, and client-side type/size errors.
- `src/components/booking/booking-wizard.tsx`, `src/lib/menu.ts` and `src/lib/data.ts` need no display change: packages already use `p.image`, and accepting uploaded URLs in `packagePhoto()` makes them flow through.
- Tests cover: uploaded URL accepted by `packagePhoto()`, arbitrary URL rejected, empty file helper, and static route checks for the package form and save action. Verification runs `npm test`, `npm run typecheck`, `npm run lint`, and `npm run build`.

## Left to the builder

- Keep the existing `PACKAGE_PHOTOS` order and labels.
- Keep the package preview at the current 64px size, matching services.
- Choose the exact object-name prefix (`package-`); no owner-visible effect.
