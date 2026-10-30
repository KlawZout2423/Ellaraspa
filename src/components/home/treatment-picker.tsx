"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

type Need = { label: string; service: number };
type Pick = { id: string; name: string; image: string };

/** The owner's own words, which glow when chosen and suggest a service to book. */
export function TreatmentPicker({ needs, services }: { needs: Need[]; services: Pick[] }) {
  const [picked, setPicked] = useState(0);
  const service = services[needs[picked].service];

  return (
    <>
      <div className="dome-words" role="group" aria-label="Choose what you need">
        {needs.map((need, i) => (
          <button
            key={`${need.service}-${need.label}`}
            type="button"
            aria-pressed={i === picked}
            onClick={() => setPicked(i)}
            onMouseEnter={() => {
              if (window.matchMedia("(hover: hover)").matches) setPicked(i);
            }}
          >
            {need.label}
          </button>
        ))}
      </div>
      <div className="dome-answer" aria-live="polite">
        <div className="orbit">
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle
              cx="50"
              cy="50"
              r="49.5"
              fill="none"
              stroke="#e7cb94"
              strokeWidth="1.2"
              vectorEffect="non-scaling-stroke"
              pathLength="100"
              strokeDasharray="86 14"
            />
          </svg>
          <div className="orbit-inner">
            {services.map((s) => (
              <Image
                key={s.id}
                src={s.image}
                alt=""
                fill
                sizes="15rem"
                className={`object-cover ${s.id === service.id ? "is-on" : ""}`}
              />
            ))}
          </div>
        </div>
        <div>
          <p className="eyebrow text-gold-300">We&apos;d suggest</p>
          <p key={service.id} className="value-in mt-1.5 mb-5 font-display text-4xl leading-tight font-light sm:text-5xl lg:text-6xl">
            {service.name}
          </p>
          <Link href={`/book?service=${service.id}`} className="btn-lux-light">
            Book this treatment
          </Link>
        </div>
      </div>
    </>
  );
}
