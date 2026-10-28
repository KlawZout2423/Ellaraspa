import { Suspense, ViewTransition } from "react";

/**
 * Page-level enter/exit animation. Used in template.tsx files, which remount on
 * every navigation, so the old page fades out and the new one rises in.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter="page-in" exit="page-out" default="none">
      {children}
    </ViewTransition>
  );
}

/**
 * Suspense boundary whose skeleton slides away and whose content slides up when
 * it arrives, instead of popping in.
 */
export function Reveal({ fallback, children }: { fallback: React.ReactNode; children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <ViewTransition exit="skeleton-out" default="none">
          {fallback}
        </ViewTransition>
      }
    >
      <ViewTransition enter="content-in" default="none">
        {children}
      </ViewTransition>
    </Suspense>
  );
}

/**
 * Crossfades (or slides, for links tagged nav-forward / nav-back) between
 * versions of the same view, e.g. one schedule day to the next.
 */
export function Swap({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <ViewTransition
      key={id}
      enter={{ "nav-forward": "nav-forward", "nav-back": "nav-back", default: "swap" }}
      exit={{ "nav-forward": "nav-forward", "nav-back": "nav-back", default: "swap" }}
      default="none"
    >
      {children}
    </ViewTransition>
  );
}
