"use client";

import { useEffect, useRef } from "react";
import { ringFrame } from "@/lib/journey";
import { motionAllowed, watchScroll } from "./watch-scroll";

const FRAME_PROPS = ["--r", "--zoom", "--turn", "--line", "--hint", "--cta"];

/**
 * On a computer, pins the hero while the logo's ring opens with the scroll. Phones skip it: the
 * spa photo fills the first screen with the Book button, and the services follow straight after.
 */
export function RingStage({ children }: { children: React.ReactNode }) {
  const stage = useRef<HTMLElement>(null);
  const pin = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!motionAllowed()) return;
    const phone = window.matchMedia("(width < 48rem)");
    return watchScroll(() => {
      if (!stage.current || !pin.current) return;
      const el = pin.current;
      if (phone.matches) {
        // Turned from landscape to portrait: hand the frame back to the phone styles.
        if (el.style.length) FRAME_PROPS.forEach((prop) => el.style.removeProperty(prop));
        el.removeAttribute("data-live");
        return;
      }
      const frame = ringFrame({
        scrolled: parseFloat(getComputedStyle(el).top) - stage.current.getBoundingClientRect().top,
        travel: stage.current.offsetHeight - el.offsetHeight,
        width: el.offsetWidth,
        height: el.offsetHeight,
      });
      el.style.setProperty("--r", `${frame.radius.toFixed(1)}px`);
      el.style.setProperty("--zoom", frame.zoom.toFixed(3));
      el.style.setProperty("--turn", `${frame.rotate.toFixed(1)}deg`);
      el.style.setProperty("--line", frame.lineOpacity.toFixed(3));
      el.style.setProperty("--hint", frame.hint.toFixed(3));
      el.style.setProperty("--cta", frame.cta.toFixed(3));
      el.toggleAttribute("data-live", frame.cta > 0.5);
    });
  }, []);

  return (
    <section ref={stage} className="ring-stage">
      <div ref={pin} className="ring-pin">
        {children}
      </div>
    </section>
  );
}
