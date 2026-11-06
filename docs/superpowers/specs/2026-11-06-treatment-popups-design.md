# Treatment pop-ups, with packages in the treatment list: design

Date: 2026-11-06 · Status: waiting for Eugene's approval · Size: small

## Why

The owner wants guests to know what to expect from a treatment before they book it, the way
packages already show what's included. He also wants packages listed among the treatments,
marked so guests can tell they're special packages.

## Decided with Eugene

- **A pop-up for every treatment**, on the home page and on the Book page. Tapping a treatment
  opens the pop-up, and "Book this treatment" continues to choosing a day.
- **Packages in the treatment list**, on both pages, marked "Special package". Tapping one opens
  today's package pop-up with Call and WhatsApp. Packages still can't be booked online.
- **Approach A:** one shared pop-up for treatments and packages. Treatments get a new "What to
  expect" list. Packages stay a separate table, managed on the dashboard's Packages page as
  now.

## Approaches considered

| | Approach | Trade-off |
| --- | --- | --- |
| **A (chosen)** | One shared pop-up. A new `services.expect` list. Packages stay their own table, and the two lists are merged on the page. | One small database change, and the existing package pop-up gets generalised. |
| B | Packages become a kind of service (a flag on `services`) | Every part of booking, availability, reports and the therapist rules would have to keep packages out. Too risky for a display change. |
| C | A separate new pop-up for treatments | Quicker to start, but the two pop-ups would drift apart in look and behaviour. |

## Goals

1. Every treatment opens a pop-up with:
   - the photo, the name, the short line (`description`), "60 minutes" and the price
   - a "What to expect" list
   - "Book this treatment"
2. Packages appear after the treatments in both lists, with a gold "Special package" mark, and
   open the package pop-up.
3. The owner writes "What to expect" for each treatment under Services, one line per item.

## Non-goals

- Booking packages online.
- Changing the "Find your treatment" picker on the home page, or the dashboard Packages page.

## Design

### Data: migration `0011_treatment_expect.sql`

- **The column:** `alter table public.services add column if not exists expect text[] not null default '{}';`
- **Reads:** nothing else changes. Guests can already read services, and `getActiveServices()`
  selects `*`.
- **Before the migration runs:** the code must cope with the column being missing, treating
  missing as `[]`. Then deploy order doesn't matter.

### Types and dashboard

- **The type:** `Service` gains `expect: string[]`. The placeholder `OWNER_SERVICES`
  (`src/lib/brand.ts`) get `expect: []`.
- **The Services form:** a "What to expect (one per line)" textarea under Description.
- **Saving:** `saveService` splits the lines with `includesFrom` (from `src/lib/packages.ts`),
  allows at most 10 items of at most 120 characters each, and allows an empty list.

### The shared pop-up

- **Where it comes from:** generalise `PackageSheet` (in `src/components/home/package-list.tsx`)
  into a shared component used by both pages.
- **Look and behaviour:** the same as today: a bottom sheet on phones, a centred dialog on
  computers, closing with the X, Escape or a tap outside, and locking page scroll while open.
- **For a treatment:**
  - the photo (`serviceImage(name)`), the name, the description, and "60 minutes · {price}"
  - "What to expect" with ✦ bullets, left out entirely when the list is empty
  - the "Book this treatment" button
- **For a package:** what it shows today, including the "Special package" mark above the name.

### Home page (`src/app/(site)/page.tsx`)

- **The list:** "Our services" (both the computer reader and the phone arches) lists the
  treatments, then the active packages.
- **Tapping an entry:** opens the pop-up instead of linking straight to `/book`.
- **For treatments,** "Book this treatment" goes to `/book?service=<id>`, as the link does
  today.
- **For packages,** the entry shows the package photo, name, price and the "Special package"
  mark.
- **What goes:** the separate "Packages" section ("Stay a little longer"), so nothing shows
  twice.

### Book page (`src/app/(site)/book/page.tsx`, `src/components/booking/booking-wizard.tsx`)

- **What it loads:** active packages and the WhatsApp number, as well as the services.
- **Step 1, "Choose your treatment":** lists the treatments, then the packages with the mark.
- **Tapping a treatment:** opens the pop-up. "Book this treatment" closes it and does what
  tapping the treatment does today: it moves to step 2, or shows the "opens soon, please call"
  note for a placeholder service.
- **Tapping a package:** opens the package pop-up.
- **Arriving from the home page** with `?service=`: skip the pop-up, as today, since the guest
  has just seen it.

## Calls I made (Eugene can overrule)

- The home page's separate Packages section is removed.
- Packages are listed after the treatments, not mixed in.
- "What to expect" is a list (like "What's included"), not a paragraph. The treatment pop-up
  shows "60 minutes".
- A treatment with no "What to expect" yet still gets a pop-up, just without that list.

## Testing

- **Unit tests** for any new pure helpers: merging treatments and packages into one list, and
  the `expect` parsing limits in `saveService`'s schema if it's extracted.
- **`tests/routes.test.mjs`** stays green.
- **Check by hand on a phone and a computer width:**
  - the pop-up opens and closes on both pages
  - "Book this treatment" reaches step 2
  - a package shows Call and WhatsApp
  - the empty "What to expect" case
  - the page works before migration 0011 has run
