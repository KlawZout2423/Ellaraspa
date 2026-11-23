# Treatment photos and wording

Date: 2026-11-23. Size: a small change.

## Why

The owner has edited prices and written most of the treatment wording himself in the dashboard. Two things still let the site down:

- **Repeated photos.** Treatments have no photo of their own: the site guesses one from the name. All 7 massages show the same back-massage photo, and Sauna Bath and both packages share the candles photo.
- **Gaps in the wording.** Facial Treatments and Nail Care have no "What to expect", five descriptions are flyer slogans (Chair Massage carries the Body Treatments slogan), and there are a few typos.

## Goals

- Every treatment and package shows its own real photo, chosen to fit it.
- Every treatment has a plain description and a "What to expect".
- The owner can change a treatment's photo himself, the way he already can for packages, so repeats don't creep back as he adds treatments.

## Non-goals and anti-goals

- No rewriting the owner's own wording: fill gaps, replace slogans, fix typos only.
- Never touch prices, and never change what has already been booked.
- No photo uploads (a bigger feature, not needed for this).
- Package text stays as it is.

## Approaches

- **A. Photo tied to the name in code.** Quickest and needs no paste for photos, but the owner can't change a photo and new treatments fall back to repeats.
- **B. Photo picker on each treatment (chosen).** Treatments and packages pick from one shared list of spa photos in the dashboard. Costs a database column, the picker and tests, and keeps the owner in control.
- **C. Owner uploads his own photos.** Much bigger and not needed to fix the repeats. Dropped.

Eugene chose B.

## The photos

Real photographs only. New ones come from Pexels (free for commercial use, no credit required; still listed in the README with links), saved at about 1600 px wide under new file names.

| Treatment or package | Photo | Source |
| --- | --- | --- |
| Swedish Massage | Oiled hands on a client's back by candlelight | `swedish-massage.jpg`, sent by Eugene 2026-11-23 (736 px wide) |
| Swedish Massage + sauna Bath | Empty wooden sauna with rolled towels | `sauna.jpg`, sent by Eugene 2026-11-23 |
| Deep Tissue Massage | Therapist's hands on an African woman's shoulder, eyes closed | `deep-tissue.jpg`, sent by Eugene 2026-11-23 (750 px square; matched by name in code, not yet pushed; source and licence unconfirmed) |
| Facial Treatments | `facial-glow.jpg` | already on the site |
| Chair Massage | Client on a massage chair, seen from above | `chair-massage.jpg`, sent by Eugene 2026-11-23 (only 400 px wide; swap for a larger one) |
| Hot Stone Therapy | `salt-stones.jpg` (stones laid along a back) | the owner's |
| Aromatherapy Massage | Oil poured on an African woman's back, candles and oil jars | `aromatherapy.jpg`, sent by Eugene 2026-11-23 (600 px wide) |
| Nail Care | Dark-skinned hands, polish being applied | `manicure.jpg`, sent by Eugene 2026-11-23 (`nail-care.jpg` stays on the pick list) |
| Indian Head massage | Hands massaging a woman's head | [Pexels 6629549](https://www.pexels.com/photo/hands-of-a-person-massaging-a-woman-s-head-6629549/) (new) |
| Royal Thai Massage | Therapist giving an assisted Thai stretch | [Pexels 6186750](https://www.pexels.com/photo/woman-in-red-shirt-making-thai-massage-6186750/) (new) |
| Sauna Bath | Woman relaxing in an infrared sauna | `sauna-relax.jpg`, sent by Eugene 2026-11-23 (shrunk to 1600 px) |
| Elara One Day Couple Hideout | African couple in robes with coffee and fruit in bed | `couple-breakfast.jpg`, sent by Eugene 2026-11-23 (on the pick list; choose it in the dashboard) |
| Elara 2 Days Full package | African woman in a robe with a breakfast tray in bed | `breakfast-in-bed.jpg`, sent by Eugene 2026-11-23 (on the pick list; choose it in the dashboard) |

`back-massage.jpg` and `therapist.jpg` (the owner's, and they look AI-made) stay on the pick list and on the home and About pages, but no treatment uses them by default.

## The wording

Only these change. Everything else stays exactly as the owner wrote it.

**Descriptions replacing slogans**

| Treatment | Now | Proposed |
| --- | --- | --- |
| Swedish Massage + sauna Bath | Release Tension \| Restore Balance | Warm up in the sauna, then unwind with a full-body Swedish massage. |
| Facial Treatments | Healthy Skin \| Natural Glow | Gentle care that leaves your skin feeling fresh, healthy and glowing. |
| Chair Massage | Nourish \| Rejuvenate | A quick seated massage for your neck, shoulders and back. |
| Nail Care | Healthy Nails / Lasting Confidence | Care for your nails, so they look neat and feel healthy. |
| Indian Head massage | Mind \| Body \| Spirit | A soothing massage for your scalp, neck and shoulders that calms a busy mind. |

**"What to expect" added**

- Facial Treatments: "Relax as your face is gently cleansed and cared for" · "Leave with skin that feels fresh, soft and glowing"
- Nail Care: "Relax while your nails are cleaned, shaped and cared for" · "Leave with neat, healthy-looking nails"

**Typos fixed**

- Deep Tissue Massage: "Expert improved mobility…" becomes "Expect improved mobility, reduced tension, and a feeling of relief".
- Chair Massage: "Enjoy 30 minutes chair massage focuses on neck, shoulders, back, and arms to ease tension" becomes "Enjoy a 30-minute chair massage that focuses on your neck, shoulders, back and arms to ease tension".
- Indian Head massage: "…scalp, neck, shoulder, and upper back" becomes "…scalp, neck, shoulders, and upper back".

**Names left alone (Claude's call).** Fixing the capitals in "Indian Head massage" and "Swedish Massage + sauna Bath" would split each into two rows on the Reports page, because past bookings keep the name they were made under. The owner can rename them in the dashboard if he accepts that.

**Flag for the owner, not changed:** Chair Massage is described as 30 minutes, but bookings hold a 60-minute slot and the confirmation page says "60 minutes".

## How it fits together

- One shared list of spa photos (today's package list plus the new ones) feeds both the treatment and package pickers.
- Treatments get an optional photo in the database. When none is chosen, or it isn't on the list, the site falls back to a guess from the name, with better rules so each kind of treatment gets its own photo. The site works the same before and after the database change is pasted.
- The booking confirmation page only knows the treatment's name, so it uses the name-based guess. The rules are set so the owner's 11 treatments get the same photo there as everywhere else.
- One SQL paste (migration 0014) adds the photo column, sets each treatment's photo and the wording above, and sets the two package photos. Rows are matched by name, so it never touches prices, and it's safe to run twice. It gets tested in PGlite before Eugene pastes it.

## Left to the builder

The photo labels in the picker, the exact name-matching rules, the picker's layout on the treatment form, and the test list.
