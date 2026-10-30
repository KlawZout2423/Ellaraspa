"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { motionAllowed } from "./watch-scroll";

/** Computers: a large arched picture beside the list, following what is being read. */
export function TreatmentReader({ pictures, children }: { pictures: string[]; children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const entries = Array.from(root.current?.querySelectorAll("[data-entry]") ?? []);
    const highlight = (entry: Element) => {
      setActive(entries.indexOf(entry));
      entries.forEach((e) => e.toggleAttribute("data-here", e === entry));
    };
    if (motionAllowed()) root.current?.toggleAttribute("data-live", true);
    if (entries[0]) highlight(entries[0]);
    const io = new IntersectionObserver(
      (seen) => seen.forEach((s) => s.isIntersecting && highlight(s.target)),
      { rootMargin: "-46% 0px -46% 0px" },
    );
    entries.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);

  return (
    <div ref={root} className="reader">
      <div className="reader-frame">
        <div className="absolute inset-0">
          {pictures.map((src, i) => (
            <Image
              key={i}
              src={src}
              alt=""
              fill
              loading={i === 0 ? "eager" : "lazy"}
              sizes="(min-width: 768px) 45vw, 1px"
              className={`object-cover ${i === active ? "is-on" : ""}`}
            />
          ))}
        </div>
      </div>
      <div>{children}</div>
    </div>
  );
}

/** Phones: swipeable arches, with the centred one lit up. */
export function ArchSwiper({ title, children }: { title: React.ReactNode; children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (!motionAllowed()) return;
    root.current?.toggleAttribute("data-live", true);
    const io = new IntersectionObserver(
      (seen) => seen.forEach((s) => s.target.toggleAttribute("data-lit", s.isIntersecting)),
      { root: list.current, threshold: 0.72 },
    );
    list.current?.querySelectorAll(".arch-card").forEach((card) => io.observe(card));
    return () => io.disconnect();
  }, []);

  return (
    <div ref={root} className="arches">
      {title}
      <ul ref={list} className="arch-list">
        {children}
      </ul>
    </div>
  );
}
