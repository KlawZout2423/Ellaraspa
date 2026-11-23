/**
 * The longest a page waits on one lookup for its saved copy (settings, treatments, packages).
 * The Supabase client already retries a dropped connection by itself (up to four tries, waiting
 * 1, 2 and 4 seconds between them), so on a bad network a lookup can run on for a minute or more.
 * Next.js stops waiting for a saved copy after 50 seconds and shows an error, or fails the build.
 * Capping the lookup well inside that lets the page fall back to its defaults instead.
 */
export const SITE_READ_LIMIT_MS = 15_000;

/** Cancels the lookup, retries included, once `ms` have passed. It then returns an error. */
export function withinLimit<Q extends { abortSignal(signal: AbortSignal): Q }>(query: Q, ms = SITE_READ_LIMIT_MS): Q {
  return query.abortSignal(AbortSignal.timeout(ms));
}
