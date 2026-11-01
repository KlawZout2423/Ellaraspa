"use client";

import { useEffect } from "react";

function revealElement(el: Element) {
  requestAnimationFrame(() => {
    el.classList.add("in");
  });
}

/**
 * Adds `.in` to every `.reveal` element as it scrolls into view, including ones
 * that stream in later.
 */
export function ScrollReveal() {
  useEffect(() => {
    if (!document.documentElement.hasAttribute("data-motion")) return;

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          io.unobserve(entry.target);
          revealElement(entry.target);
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

/**
 * Runs before first paint and always opts in to motion. Phones in battery saver or with "remove animations"
 * report reduced motion, and the site used to go completely still for them, which the owner does not want.
 */
export const MOTION_SCRIPT = `try{document.documentElement.setAttribute("data-motion","")}catch(e){}`;
