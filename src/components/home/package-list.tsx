"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { MessageCircle, Phone, X } from "lucide-react";
import { telHref, whatsappHref } from "@/lib/contact";
import { reserveMessage } from "@/lib/packages";

export type PackageCard = {
  id: string;
  name: string;
  label: string;
  description: string;
  includes: string[];
  price: string;
  image: string;
};

/** Package cards. Tapping one slides up what it includes, with ways to reserve it. */
export function PackageList({
  packages,
  phone,
  whatsapp,
}: {
  packages: PackageCard[];
  phone: string;
  whatsapp: string;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = packages.find((p) => p.id === openId) ?? null;

  return (
    <>
      <ul className="mx-auto flex max-w-6xl flex-wrap justify-center gap-x-8 gap-y-12">
        {packages.map((p) => (
          <li key={p.id} className="w-full max-w-md">
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => setOpenId(p.id)}
              className="group block w-full text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-500"
            >
              <span className="arch relative block aspect-[5/4] overflow-hidden outline outline-1 outline-offset-[6px] outline-gold-500/50">
                <Image
                  src={p.image}
                  alt=""
                  fill
                  sizes="(min-width: 768px) 28rem, 90vw"
                  className="object-cover transition-transform duration-[1.2s] ease-soft group-hover:scale-105"
                />
              </span>
              {p.label && <span className="eyebrow mt-6 block">{p.label}</span>}
              <span className="mt-2 block font-display text-4xl leading-[1.05] font-light text-forest-800 sm:text-5xl">
                {p.name}
              </span>
              <span className="mt-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
                <span className="font-medium text-forest-900">{p.price}</span>
                <span className="reader-link mt-0 text-xs font-medium tracking-[0.2em] text-gold-600 uppercase">
                  See what&apos;s included <span aria-hidden="true">→</span>
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <PackageSheet pkg={open} phone={phone} whatsapp={whatsapp} onClose={() => setOpenId(null)} />
    </>
  );
}

function PackageSheet({
  pkg,
  phone,
  whatsapp,
  onClose,
}: {
  pkg: PackageCard | null;
  phone: string;
  whatsapp: string;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const open = pkg !== null;

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="package-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="package-sheet mx-0 mt-auto mb-0 max-h-[92dvh] w-full max-w-none overflow-hidden rounded-t-3xl bg-cream-50 p-0 text-forest-950 shadow-2xl backdrop:bg-forest-950/60 md:m-auto md:h-[min(88vh,38rem)] md:max-h-none md:w-[calc(100%-4rem)] md:max-w-4xl md:rounded-3xl"
    >
      {pkg && (
        <div className="flex max-h-[inherit] flex-col md:grid md:h-full md:max-h-none md:grid-cols-[0.9fr_1.1fr] md:grid-rows-[minmax(0,1fr)]">
          <div className="relative h-44 shrink-0 md:h-auto">
            <Image src={pkg.image} alt="" fill sizes="(min-width: 768px) 40vw, 100vw" className="object-cover" />
            <span aria-hidden="true" className="absolute top-2.5 left-1/2 h-1 w-10 -translate-x-1/2 rounded-full bg-cream-50/80 md:hidden" />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:px-10 md:py-10">
            <div className="flex items-start justify-between gap-4">
              {pkg.label ? <p className="eyebrow">{pkg.label}</p> : <span />}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="-mt-2 -mr-2 rounded-full p-2 text-stone-500 transition-colors hover:bg-cream-200 hover:text-forest-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <h3 id="package-title" className="mt-1 font-display text-4xl leading-[1.05] font-light text-forest-800 md:text-5xl">
              {pkg.name}
            </h3>
            {pkg.description && <p className="mt-4 leading-relaxed text-stone-600">{pkg.description}</p>}

            <p className="eyebrow mt-7">What&apos;s included</p>
            <ul className="mt-2">
              {pkg.includes.map((item) => (
                <li key={item} className="flex gap-3 border-b border-cream-200 py-3 text-forest-900">
                  <span aria-hidden="true" className="text-gold-500">
                    ✦
                  </span>
                  {item}
                </li>
              ))}
            </ul>

            <p className="mt-6 font-display text-3xl text-forest-900">{pkg.price}</p>
            <p className="mt-1 text-sm text-stone-500">Call or WhatsApp us to choose your date.</p>

            <div className="mt-6 flex flex-wrap gap-3">
              {phone && (
                <a href={telHref(phone)} className="btn-primary flex-1">
                  <Phone className="h-4 w-4" aria-hidden="true" />
                  Call to reserve
                </a>
              )}
              {whatsapp && (
                <a
                  href={whatsappHref(whatsapp, reserveMessage(pkg.name))}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn flex-1 border border-[#1f8f4e]/30 text-[#17703d] hover:bg-[#1f8f4e]/5"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  WhatsApp
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
