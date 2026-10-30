"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Sticky header that gains a shadow once the page scrolls, and turns to
 * candlelight when it reaches a section marked `data-night-start`.
 */
export function SiteHeader({ children }: { children: React.ReactNode }) {
  const [scrolled, setScrolled] = useState(false);
  const [night, setNight] = useState(false);
  const header = useRef<HTMLElement>(null);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 12);
      const start = document.querySelector("[data-night-start]");
      setNight(!!start && start.getBoundingClientRect().top <= (header.current?.offsetHeight ?? 0));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const tone = night
    ? "border-white/10 bg-forest-950/85 text-cream-50"
    : scrolled
      ? "border-cream-200/80 bg-cream-50/95 text-forest-900 shadow-[0_8px_30px_-12px_rgba(23,30,16,0.18)]"
      : "border-transparent bg-cream-50/80 text-forest-900";

  return (
    <header
      ref={header}
      data-night={night}
      style={{ viewTransitionName: "site-header" }}
      className={`group sticky top-0 z-30 border-b backdrop-blur transition-[background-color,box-shadow,border-color,color] duration-700 ${tone}`}
    >
      {children}
    </header>
  );
}
