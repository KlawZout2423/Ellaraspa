"use client";

import Image from "next/image";
import { useState } from "react";
import { DetailSheet, PackageMark } from "@/components/detail-sheet";
import { ASK_FOR_PRICE } from "@/lib/format";
import type { MenuItem } from "@/lib/menu";
import { ArchSwiper, TreatmentReader } from "./treatments";

const NUMERALS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

const linkText = (item: MenuItem) => (item.kind === "package" ? "What's included" : "What to expect");
const shownPrice = (item: MenuItem) => (item.price === ASK_FOR_PRICE ? null : item.price);

/** "Our services": treatments, then special packages (so a treatment's index is its numeral). Each opens its details. */
export function HomeMenu({ items, phone, whatsapp }: { items: MenuItem[]; phone: string; whatsapp: string }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = items.find((i) => i.id === openId) ?? null;

  return (
    <>
      <TreatmentReader pictures={items.map((i) => i.image)}>
        <p className="eyebrow mb-6">Our services</p>
        {items.map((item, i) => {
          const price = shownPrice(item);
          return (
            <article key={item.id} data-entry="" className="reader-entry">
              {item.kind === "package" ? (
                <PackageMark />
              ) : (
                <span className="font-display text-2xl text-gold-600 italic">{NUMERALS[i] ?? i + 1}</span>
              )}
              <h3 className="font-display text-6xl leading-none font-light text-forest-800 lg:text-7xl xl:text-8xl">
                {item.name}
              </h3>
              <p className="text-stone-600">{item.kind === "package" && item.label ? item.label : item.description}</p>
              {price && <p className="font-medium text-forest-900">{price}</p>}
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => setOpenId(item.id)}
                className="reader-link text-xs font-medium tracking-[0.2em] uppercase"
              >
                {linkText(item)} <span aria-hidden="true">→</span>
              </button>
            </article>
          );
        })}
      </TreatmentReader>

      <ArchSwiper
        title={
          <div className="mb-8 flex items-center justify-center gap-4">
            <span aria-hidden="true" className="h-px w-16 bg-gold-500/40" />
            <h3 className="font-display text-4xl font-light whitespace-nowrap text-forest-800">Our services</h3>
            <span aria-hidden="true" className="h-px w-16 bg-gold-500/40" />
          </div>
        }
      >
        {items.map((item, i) => {
          const price = shownPrice(item);
          return (
            <li key={item.id} className="arch-card" data-lit={i === 0 ? "" : undefined}>
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => setOpenId(item.id)}
                className="block w-full text-left"
              >
                <span className="arch-photo block">
                  <Image src={item.image} alt="" fill sizes="62vw" className="object-cover" />
                </span>
                {item.kind === "package" && <PackageMark className="mt-5" />}
                <span
                  className={`${item.kind === "package" ? "mt-2" : "mt-5"} block font-display text-3xl leading-tight font-light text-forest-800`}
                >
                  {item.name}
                </span>
                <span className="mt-1 block text-sm text-stone-600">
                  {item.kind === "package" && item.label ? item.label : item.description}
                </span>
                {price && <span className="mt-1 block text-sm font-medium text-forest-900">{price}</span>}
                <span className="mt-2 block text-xs font-medium tracking-[0.2em] text-gold-600 uppercase">
                  {linkText(item)} <span aria-hidden="true">→</span>
                </span>
              </button>
            </li>
          );
        })}
      </ArchSwiper>

      <DetailSheet item={open} phone={phone} whatsapp={whatsapp} onClose={() => setOpenId(null)} />
    </>
  );
}
