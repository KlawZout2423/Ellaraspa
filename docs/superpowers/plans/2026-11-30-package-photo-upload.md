# Package photo upload implementation plan

> **For agentic workers:** Implement task by task. Steps use checkbox (`- [x]`) syntax.

**Design:** `docs/superpowers/specs/2026-11-30-package-photo-upload-design.md`

**Goal:** Packages get the same existing-photo picker and phone upload as services, and clearing the file input saves the suggested photo instead of reporting an empty upload.

**Branch:** `feat/package-photo-upload`, from `main`.

## Global constraints

- Read the Next.js image guide in `node_modules/next/dist/docs/01-app/03-api-reference/02-components/image.md` before editing image code; `remotePatterns` must stay limited to this spa’s own Supabase host.
- No new migration or dependency. Reuse the public-read `service-photos` bucket.
- Only curated paths and URLs from our own Storage host may be saved.
- Owner-only server action; upload and deletion use the service-role client.
- Testable logic stays in `src/lib/*.ts` with relative imports so `tests/*.test.mjs` can load it.
- Write each test before the code it covers; run it and watch it fail first.
- Localhost runtime error about `images.remotePatterns` is expected if the dev server was started before `next.config.ts` read `NEXT_PUBLIC_SUPABASE_URL`; restart it after the work. The config already derives the correct host.

---

## Task 1: Ignore empty file inputs

**Files:** `src/lib/photo-rules.ts`, `src/app/dashboard/actions.ts`, `tests/photo-rules.test.mjs`

- [x] Add a failing test for `isChosenPhotoFile`: an empty `File`, a string path and `null` return false; a real `File` returns true.
- [x] Add `isChosenPhotoFile(file: unknown): file is File` to `photo-rules.ts`: requires a non-empty `File` with an `arrayBuffer` method.
- [x] Use it in `saveService` so a cleared file input is ignored and the selected dropdown value is saved.
- [x] Run `node --test --experimental-strip-types tests/photo-rules.test.mjs`; expect all tests pass.
- [x] Commit: `fix: ignore cleared service photo input`.

## Task 2: Accept uploaded package photos

**Files:** `src/lib/packages.ts`, `src/lib/package-rules.ts`, `tests/packages.test.mjs`

- [x] Add a failing test: an uploaded URL on this spa's Storage host is returned unchanged; another host still falls back to the first built-in photo.
- [x] Make `packagePhoto()` accept `isUploadedPhoto()` URLs as well as curated paths, keeping the first-photo fallback for blank/unknown values.
- [x] Run `node --test --experimental-strip-types tests/packages.test.mjs`; expect all tests pass.
- [x] Commit: `feat: accept uploaded package photos`.

## Task 3: Save and clean up package uploads

**Files:** `src/app/dashboard/actions.ts`, `tests/routes.test.mjs`

- [x] Add a failing static test: `savePackage` filters string fields, checks `isChosenPhotoFile`, uploads through the shared helper, and removes a superseded uploaded photo; `saveService` also uses the empty-file guard.
- [x] Rename the shared service-specific upload/remove helpers to spa-photo helpers, keeping the same bucket, magic-byte validation and 5 MB limit.
- [x] Update `savePackage` to: check the owner, parse string fields only, read the previous image, upload on save, remove the upload if the DB write fails, remove a superseded uploaded blob after success, and keep the existing cache invalidation.
- [x] Run `node --test --experimental-strip-types tests/routes.test.mjs`; expect all tests pass.
- [x] Commit: `feat: save package photo uploads`.

## Task 4: Package form picker and preview

**Files:** `src/app/dashboard/packages/package-form.tsx`, `tests/routes.test.mjs`

- [x] Add failing static expectations for `Upload from phone`, `Clear new photo`, `Use suggested photo`, live preview state, and client type/size checks in `PackageForm`.
- [x] Mirror `ServiceForm`: state for selected photo, blob preview, upload error, hidden file input, validation, clear button, “New photo ready” note, and 64px preview.
- [x] Run `node --test --experimental-strip-types tests/routes.test.mjs`; expect all tests pass.
- [x] Commit: `feat: add phone photo upload to packages`.

## Task 5: Verification and handover

- [x] Run `npm test`, `npm run typecheck`, `npm run lint`, and `npm run build`; pre-existing `tests/time.test.mjs` lint warnings are acceptable.
- [x] Confirm no secret values appear in client bundles and no secrets are tracked.
- [x] Write a short handover: restart the local dev server for the image config, apply `0016_service_photo_uploads.sql` in Supabase, and do not push or merge without permission.
- [x] Commit the plan close-out if any tracked plan files change.
