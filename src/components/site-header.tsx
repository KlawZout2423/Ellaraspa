"use client";

import { useEffect, useState } from "react";

/** Sticky header that tightens and gains a shadow once the page scrolls. */
export function SiteHeader({ children }: { children: React.ReactNode }) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      data-scrolled={scrolled}
      style={{ viewTransitionName: "site-header" }}
      className="group sticky top-0 z-30 border-b border-transparent bg-cream-50/80 backdrop-blur transition-[background-color,box-shadow,border-color] duration-500 data-[scrolled=true]:border-cream-200/80 data-[scrolled=true]:bg-cream-50/95 data-[scrolled=true]:shadow-[0_8px_30px_-12px_rgba(14,32,22,0.18)]"
    >
      {children}
    </header>
  );
}
