"use client";

import { useActionState, useState } from "react";
import { Heart, Star } from "lucide-react";
import { sendFeedback } from "../../my-booking/actions";

const LABELS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

export function FeedbackForm({ reference }: { reference: string }) {
  const [state, action, pending] = useActionState(sendFeedback, null);
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);

  if (state?.ok) {
    return (
      <div className="rise-in py-4 text-center">
        <Heart className="mx-auto h-10 w-10 fill-gold-400 text-gold-500" aria-hidden="true" />
        <p className="mt-3 font-display text-2xl text-forest-900">Thank you!</p>
        <p className="text-sm text-stone-600">Your feedback helps us care for every guest better.</p>
      </div>
    );
  }

  const shown = hover || rating;
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="reference" value={reference} />
      <input type="hidden" name="rating" value={rating} />
      <fieldset>
        <legend className="sr-only">Rating</legend>
        <div className="flex justify-center gap-1" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-label={`${n} star${n > 1 ? "s" : ""}: ${LABELS[n]}`}
              aria-pressed={rating === n}
              onClick={() => setRating(n)}
              onMouseEnter={() => setHover(n)}
              className="rounded-full p-1.5 transition hover:scale-110 focus-visible:outline-2 focus-visible:outline-gold-500"
            >
              <Star
                className={`h-10 w-10 transition ${n <= shown ? "fill-gold-400 text-gold-500" : "text-cream-300"}`}
                aria-hidden="true"
              />
            </button>
          ))}
        </div>
        <p className="mt-1 h-5 text-center text-sm font-medium text-gold-600">{LABELS[shown]}</p>
      </fieldset>
      <textarea
        name="comment"
        maxLength={1000}
        className="field min-h-24"
        placeholder="Tell us about your visit (optional)"
        aria-label="Comment"
      />
      {state && !state.ok && (
        <p role="alert" className="text-sm text-red-700">
          {state.error}
        </p>
      )}
      <button type="submit" className="btn-gold w-full" disabled={!rating || pending}>
        {pending ? "Sending…" : "Send feedback"}
      </button>
    </form>
  );
}
