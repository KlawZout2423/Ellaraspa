"use client";

import { useEffect, useRef } from "react";
import { lineProgress, scalePath } from "@/lib/journey";
import { motionAllowed, watchScroll } from "./watch-scroll";

// Drawn on a 1000 x 2000 grid, then stretched to the real size of the section it runs behind.
const ROUTE = "M-20 170 C 200 60 380 300 620 330 S 1060 380 985 620 C 940 820 1020 1000 985 1200 S 930 1560 985 1700";

/** A gold line like the one through the logo's name, drawn as you read. It ends on the dome. */
export function GoldLine() {
  const svg = useRef<SVGSVGElement>(null);
  const path = useRef<SVGPathElement>(null);

  useEffect(() => {
    const box = svg.current?.parentElement;
    if (!svg.current || !path.current || !box) return;
    const line = path.current;
    const canvas = svg.current;
    let length = 0;
    let gap = 0;

    // Laid out in real pixels, so the length and how much of it is drawn are exact.
    const layout = () => {
      const { offsetWidth: width, offsetHeight: height } = box;
      const dome = document.querySelector("[data-night-start]");
      gap = dome ? dome.getBoundingClientRect().top - box.getBoundingClientRect().bottom - 14 : 0;
      canvas.setAttribute("viewBox", `0 0 ${width} ${height}`);
      line.setAttribute(
        "d",
        `${scalePath(ROUTE, width / 1000, height / 2000)} S ${(width * 0.7).toFixed(1)} ${(height * 0.965).toFixed(1)} ${(width / 2).toFixed(1)} ${(height + gap).toFixed(1)}`,
      );
      length = line.getTotalLength();
      line.style.strokeDasharray = `${length}`;
    };

    const draw = () => {
      const { top, height } = box.getBoundingClientRect();
      const drawn = motionAllowed() ? lineProgress({ top, height, gap, viewport: window.innerHeight }) : 1;
      line.style.strokeDashoffset = (length * (1 - drawn)).toFixed(1);
    };

    // Treatments and the dome stream in after the first paint, which moves the end point.
    const sizes = new ResizeObserver(() => {
      layout();
      draw();
    });
    sizes.observe(document.body);
    layout();
    const stop = watchScroll(draw);
    return () => {
      sizes.disconnect();
      stop();
    };
  }, []);

  return (
    <svg ref={svg} className="gold-line" aria-hidden="true">
      <defs>
        <linearGradient id="gold-line-gradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#774f12" />
          <stop offset=".3" stopColor="#d9b264" />
          <stop offset=".65" stopColor="#956920" />
          <stop offset="1" stopColor="#c69745" />
        </linearGradient>
      </defs>
      <path ref={path} />
    </svg>
  );
}
