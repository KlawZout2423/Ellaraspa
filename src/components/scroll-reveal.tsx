"use client";

import { useEffect } from "react";

function isHydrated(el: Element): boolean {
  for (const key in el) {
    if (key.startsWith("__reactFiber$") || key.startsWith("__reactProps$")) {
      return true;
    }
  }
  return false;
}

function revealWhenHydrated(el: Element, tries = 0) {
  if (isHydrated(el) || tries > 40) {
    el.classList.add("in");
  } else {
    setTimeout(() => revealWhenHydrated(el, tries + 1), 40);
  }
}

/**
 * Adds `.in` to every `.reveal` element as it scrolls into view, including ones
 * that stream in later. Waits for React hydration on each node before mutating
 * `classList` so streamed `<Suspense>` boundaries never trigger a hydration mismatch.
 */
export function ScrollReveal() {
  useEffect(() => {
    if (!document.documentElement.hasAttribute("data-motion")) return;

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          io.unobserve(entry.target);
          revealWhenHydrated(entry.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );

    const scan = (root: ParentNode) =>
      root.querySelectorAll(".reveal:not(.in)").forEach((el) => io.observe(el));
    scan(document);

    const mo = new MutationObserver((mutations) => {
      for (const m of mutations) {
        m.addedNodes.forEach((node) => {
          if (!(node instanceof Element)) return;
          if (node.matches(".reveal:not(.in)")) io.observe(node);
          scan(node);
        });
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });

    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, []);

  return null;
}

/** Runs before first paint: opts in to motion unless the visitor prefers less of it. */
export const MOTION_SCRIPT = `try{if(!matchMedia("(prefers-reduced-motion: reduce)").matches)document.documentElement.setAttribute("data-motion","")}catch(e){}`;
