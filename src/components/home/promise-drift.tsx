"use client";

import { useEffect, useRef } from "react";
import { promiseFrame } from "@/lib/journey";
import { motionAllowed, watchScroll } from "./watch-scroll";

/** Lets the promise's lines drift apart and its photos open as it scrolls past. */
export function PromiseDrift({ children }: { children: React.ReactNode }) {
  const section = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!motionAllowed()) return;
    return watchScroll(() => {
      if (!section.current) return;
      const box = section.current.getBoundingClientRect();
      const frame = promiseFrame({ top: box.top, height: box.height, viewport: window.innerHeight });
      section.current.style.setProperty("--drift", frame.drift.toFixed(2));
      section.current.style.setProperty("--open", frame.open.toFixed(3));
    });
  }, []);

  return (
    <section ref={section} className="promise">
      {children}
    </section>
  );
}
