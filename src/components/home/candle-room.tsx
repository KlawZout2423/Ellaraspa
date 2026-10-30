"use client";

import { useEffect, useRef } from "react";
import { motionAllowed } from "./watch-scroll";

/** A dim room lit by a candle that follows the visitor and never sits perfectly still. */
export function CandleRoom({ children }: { children: React.ReactNode }) {
  const room = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = room.current;
    if (!el || !motionAllowed()) return;

    const homeX = parseFloat(getComputedStyle(el).getPropertyValue("--x"));
    const homeY = parseFloat(getComputedStyle(el).getPropertyValue("--y"));
    const narrow = el.offsetWidth < 768;
    let targetX = homeX;
    let targetY = homeY;
    let x = homeX;
    let y = homeY;
    let moved = false;
    let t = 0;
    let frame = 0;

    const tick = () => {
      t += 0.016;
      if (!moved) {
        targetX = homeX + Math.sin(t * 0.35) * (narrow ? 16 : 9);
        targetY = homeY + Math.cos(t * 0.27) * 7;
      }
      x += (targetX - x) * 0.05;
      y += (targetY - y) * 0.05;
      const flicker = 1 + Math.sin(t * 2.1) * 0.012 + Math.sin(t * 5.3) * 0.008 + Math.sin(t * 11.7) * 0.004;
      el.style.setProperty("--x", `${x.toFixed(2)}%`);
      el.style.setProperty("--y", `${y.toFixed(2)}%`);
      el.style.setProperty("--flicker", flicker.toFixed(4));
      frame = requestAnimationFrame(tick);
    };

    const follow = (e: PointerEvent) => {
      const box = el.getBoundingClientRect();
      targetX = ((e.clientX - box.left) / box.width) * 100;
      targetY = ((e.clientY - box.top) / box.height) * 100;
      moved = true;
    };
    el.addEventListener("pointermove", follow);

    // Only burns while it can be seen.
    const seen = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry.isIntersecting) frame = requestAnimationFrame(tick);
    });
    seen.observe(el);

    return () => {
      cancelAnimationFrame(frame);
      seen.disconnect();
      el.removeEventListener("pointermove", follow);
    };
  }, []);

  return (
    <section ref={room} id="book-now" className="candle-room">
      {children}
    </section>
  );
}
