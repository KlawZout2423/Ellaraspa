# Treatment Pop-ups and Packages in the Treatment List Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every treatment opens a pop-up with "What to expect", and packages appear in the
treatment list, marked "Special package", on the home page and the Book page.

**Architecture:**
- **Data:** a new `services.expect text[]` column (migration 0011). Code treats a missing column
  as `[]`.
- **The list:** a pure `menuItems()` helper merges services and packages into one list of
  `MenuItem`s, treatments first.
- **The pop-up:** the package pop-up (`PackageSheet`) becomes one shared `DetailSheet` that
  renders either kind.
- **Home page:** one client component, `HomeMenu`, renders the existing computer reader and
  phone arches from `MenuItem`s and owns the open sheet.
- **Book page:** the booking wizard's step 1 lists both kinds and opens the same sheet.

**Tech Stack:** Next.js 16, React 19, Supabase, zod, Tailwind, `node --test`.

**Spec:** `docs/superpowers/specs/2026-11-06-treatment-popups-design.md`

## Global Constraints

- **Read the Next.js docs first.** Before writing Next.js code, read the relevant guide in
  `node_modules/next/dist/docs/` (`AGENTS.md`).
- **Work on a branch:** `feat/treatment-popups`. Don't push until Eugene says so and has run
  0011.
- **Packages are never booked online.** Their pop-up keeps Call and WhatsApp
  (`reserveMessage`).
- **Exact copy:**
  - the mark: "Special package"
  - the treatment pop-up: "What to expect", "60 minutes", "Book this treatment"
  - the dashboard field: "What to expect (one per line)"
- **The "What to expect" list:** at most 10 lines, each at most 120 characters, and it may be
  empty. When it's empty, the pop-up leaves out the heading.
- **The Packages menu link** (`/#packages`, tested in `tests/packages.test.mjs`) must keep
  working.

## Review Focus

1. **Before migration 0011 runs,** services have no `expect` field. Both pages still render, and
   the pop-up shows no "What to expect". Task 2's test covers `expect` being missing.
2. **A placeholder service** (`owner-…` id, shown when the database has only sample services).
   "Book this treatment" shows the "opens soon, please call" note, as tapping it does today. This
   is in Task 4.
3. **No packages, or the packages table can't be read** (`getActivePackages` returns `[]`). The
   lists show only treatments, and nothing breaks. Task 2's test covers it.
4. **The pop-up on a phone:** it scrolls inside itself, closes with the X, Escape, or a tap
   outside, and page scroll comes back afterwards. This is behaviour kept from `PackageSheet`, and
   Task 5 checks it in the browser.
5. **Arriving on the Book page with `?service=`** still goes straight to step 2, with no pop-up.
   Task 5 checks it in the browser.

---

### Task 1: Data, the type and the dashboard field

**Files:**
- Create: `supabase/migrations/0011_treatment_expect.sql`
- Modify: `src/lib/types.ts` (`Service`)
- Modify: `src/lib/package-rules.ts` (add `expectField`)
- Modify: `src/app/dashboard/actions.ts` (`serviceSchema`)
- Modify: `src/app/dashboard/services/service-form.tsx`
- Test: `tests/packages.test.mjs` (append)

**Interfaces:**
- **Produces:**
  - `Service.expect?: string[]`. It's optional, because older rows from before 0011 lack it.
  - `expectField`: a zod schema, string → `string[]`, built with `includesFrom`.

- [ ] **Step 1: Write the failing tests**
  - `"0011 adds an empty What to expect list to every treatment, safely twice"`: the file
    includes
    `alter table public.services add column if not exists expect text[] not null default '{}'`.
  - `"What to expect is one line per item, blank lines and bullets dropped"`:
    `expectField.parse("Warm towels\n- Tea after\n\n")` deep-equals `["Warm towels", "Tea after"]`.
  - `"What to expect can be left empty"`: `expectField.parse("")` deep-equals `[]`.
  - `"What to expect allows at most 10 lines of 120 characters"`: 11 lines fail with
    "List at most 10 things to expect.", and a 121-character line fails with
    "Keep each line under 120 characters."
- [ ] **Step 2: Run them to see them fail**

  Run: `node --experimental-strip-types --test tests/packages.test.mjs`

  Expected: the 4 new tests fail (ENOENT, or `expectField` undefined).
- [ ] **Step 3: Implement**
  - **The migration:** the one statement above, with a header like 0010's.
  - **`expectField`:** add it to `package-rules.ts`.
  - **`serviceSchema`:** `expect: expectField` (default `""` when the field is absent).
  - **The Services form:** a textarea, `name="expect"`, labelled "What to expect (one per
    line)", with `defaultValue={service?.expect?.join("\n")}`, placed under Description.
- [ ] **Step 4: Run them to see them pass, plus the PGlite migration check**

  Run: `npm test` and the scratchpad `pg/check.mjs`, which picks up 0011 automatically.

  Expected: both pass.
- [ ] **Step 5: Commit**

### Task 2: `menuItems()` and the shared `DetailSheet`

**Files:**
- Create: `src/lib/menu.ts`
- Create: `src/components/detail-sheet.tsx`
- Delete: `src/components/home/package-list.tsx`. Its sheet moves into `detail-sheet.tsx`, and
  its card grid is no longer used.
- Test: `tests/menu.test.mjs`

**Interfaces:**
- **Produces, in `menu.ts`:**
  - `type MenuItem =`
    - `{ kind: "treatment"; id; name; description; expect: string[]; price: string; image: string; placeholder: boolean }`
    - `| { kind: "package"; id; name; label; description; includes: string[]; price: string; image: string }`
  - `menuItems(services: Service[], packages: Package[], currency: string): MenuItem[]`
    - treatments first, in the order given, then packages in the order given
    - `price` comes from `formatPrice`
    - a treatment's `image` is `serviceImage(name)`, and a package's is `p.image`
    - `expect` falls back to `[]`, and `placeholder` is `isPlaceholderService(id)`
- **Produces, in `detail-sheet.tsx`:**
  `DetailSheet({ item, phone, whatsapp, onClose, onBook }: { item: MenuItem | null; phone: string; whatsapp: string; onClose: () => void; onBook?: (id: string) => void })`
  - **"Book this treatment":** calls `onBook(item.id)` when `onBook` is given. Otherwise it's a
    `Link` to `/book?service=<id>`.
  - **Behaviour:** keeps `PackageSheet`'s dialog behaviour, classes and layout.
  - **Treatment content:**
    - an eyebrow, "60 minutes · {price}"
    - the name and the description
    - "What to expect" with ✦ items, only when the list isn't empty
    - the book button
  - **Package content:** what `PackageSheet` shows today, with the "Special package" mark
    above the label.

- [ ] **Step 1: Write the failing tests** (`tests/menu.test.mjs`)
  - `"treatments come first, then packages"`
  - `"a treatment without expect gets an empty list"`: covers a service row with no `expect` key
  - `"no packages means just the treatments"`
  - `"placeholder services are flagged"`: an id of `owner-massage` → `placeholder: true`
  - `"prices use the spa's price format"`: price 0 gives whatever `formatPrice(0, "GHS")`
    returns
- [ ] **Step 2: Run them to see them fail**

  Run: `node --experimental-strip-types --test tests/menu.test.mjs`

  Expected: FAIL, module not found
- [ ] **Step 3: Implement `menu.ts` and `detail-sheet.tsx`, and delete `package-list.tsx`**

  `menu.ts` imports with `.ts` extensions, like `booking-days.ts` does.
- [ ] **Step 4: Run `npm test`.** Expected: it passes. Typecheck fails until Task 3 removes the
  home page's import, which is fine inside the branch.
- [ ] **Step 5: Commit**

### Task 3: Home page

**Files:**
- Create: `src/components/home/home-menu.tsx` (client)
- Modify: `src/app/(site)/page.tsx` (`Treatments`, remove `Packages`, the section markup)

**Interfaces:**
- **Consumes:** `MenuItem`, `menuItems`, `DetailSheet`, `TreatmentReader` and `ArchSwiper`
- **Produces:** `HomeMenu({ items, phone, whatsapp }: { items: MenuItem[]; phone: string; whatsapp: string })`

- [ ] **Step 1: `HomeMenu`**
  - **Rendering:** `TreatmentReader` (`pictures = items.map(i => i.image)`) and `ArchSwiper`,
    with the same markup as today's `Treatments()`.
  - **Entries:** each entry becomes a `<button type="button" aria-haspopup="dialog">` that sets
    the open id, instead of a `Link`.
  - **Labels:** treatment entries keep their numeral, and the link line becomes "What to expect
    →". Package entries show a gold "Special package" pill where the numeral would be, and
    "What's included →".
  - **The sheet:** renders `DetailSheet` without `onBook`, so the book button is a link.
- [ ] **Step 2: `page.tsx`**
  - **`Treatments()`:** loads services, packages and settings, and renders
    `<HomeMenu items={menuItems(...)} phone={settings.phone} whatsapp={settings.whatsapp} />`.
  - **Remove** the `Packages()` function, its `<section id="packages">`, and the unused imports.
  - **Keep the menu anchor:** inside `<section id="treatments">`, wrap the `Reveal` in
    `<div id="packages" className="scroll-mt-(--head)">`, so `/#packages` lands on the combined
    list.
- [ ] **Step 3: Check it.** Run `npm test` (which includes `id="packages"`), `npm run typecheck`
  and `npm run lint`. Expected: all exit 0.
- [ ] **Step 4: Commit**

### Task 4: Book page

**Files:**
- Modify: `src/app/(site)/book/page.tsx`
- Modify: `src/components/booking/booking-wizard.tsx` (props, and the step 1 list)

**Interfaces:**
- **Consumes:** `menuItems` and `DetailSheet`
- **Produces:** `BookingWizard` gains `packages: Package[]` and `whatsapp: string`.

- [ ] **Step 1: The page** loads `getActivePackages()` and passes `packages` and
  `whatsapp={settings.whatsapp}`.
- [ ] **Step 2: The wizard's step 1**
  - **The list:** `items = menuItems(services, packages, currency)`.
  - **Treatments:** the buttons look as they do now, but tapping opens the sheet. The sheet's
    `onBook` is `(id) => { close(); pickService(services.find(s => s.id === id)!) }`.
  - **Packages:** listed after the treatments in the same card style, with the "Special
    package" pill. Tapping one opens the package sheet.
  - **Phones:** the first phone number is used for the sheet's Call button.
  - **Keep** the `soon` notice under its item.
- [ ] **Step 3: Check it.** Run `npm test`, `npm run typecheck` and `npm run lint`. Expected:
  all exit 0.
- [ ] **Step 4: Commit**

### Task 5: Verify in the browser, review, hand over

- [ ] **Step 1:** Run `npm run build`. Expected: it exits 0.
- [ ] **Step 2: Try it in the running app.** Start `npm run dev`, then open `/` and `/book` at
  phone (390 px) and computer widths. Check Review Focus 1, 4 and 5, open both kinds of pop-up,
  and check that "Book this treatment" reaches step 2. The live database has no 0011 yet, which
  covers Review Focus 1 for free.
- [ ] **Step 3: Review.** One fresh reviewer goes over the whole branch, then one fix pass.
- [ ] **Step 4: Hand over.** Give Eugene `0011_treatment_expect.sql` to paste, then merge and
  push once he says go. Order doesn't matter for this one, because reads tolerate the missing
  column. Saving a service in the dashboard needs 0011.
