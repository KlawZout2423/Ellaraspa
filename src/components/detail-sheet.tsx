"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { MessageCircle, Phone, X } from "lucide-react";
import { telHref, whatsappHref } from "@/lib/contact";
import type { MenuItem } from "@/lib/menu";
import { reserveMessage } from "@/lib/packages";

/** The gold mark that tells a special package apart from a treatment. */
export function PackageMark({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-block rounded-full bg-gold-100 px-2.5 py-0.5 text-[11px] font-semibold tracking-[0.14em] text-gold-800 uppercase ring-1 ring-gold-500/30 ${className}`}
    >
      Special package
    </span>
  );
}

/**
 * Slides up (phones) or opens in the middle (computers) to show a treatment's
 * "What to expect" or a package's "What's included". Treatments get a Book
 * button; packages are reserved by phone or WhatsApp.
 */
export function DetailSheet({
  item,
  phone,
  whatsapp,
  onClose,
  onBook,
}: {
  item: MenuItem | null;
  phone: string;
  whatsapp: string;
  onClose: () => void;
  /** Book in place (the Book page). Without it, the button links to /book. */
  onBook?: (id: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const open = item !== null;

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
      aria-labelledby="detail-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="package-sheet mx-0 mt-auto mb-0 max-h-[92dvh] w-full max-w-none overflow-hidden rounded-t-3xl bg-cream-50 p-0 text-forest-950 shadow-2xl backdrop:bg-forest-950/60 md:m-auto md:h-[min(88vh,38rem)] md:max-h-none md:w-[calc(100%-4rem)] md:max-w-4xl md:rounded-3xl"
    >
      {item && (
        <div className="flex max-h-[inherit] flex-col md:grid md:h-full md:max-h-none md:grid-cols-[0.9fr_1.1fr] md:grid-rows-[minmax(0,1fr)]">
          <div className="relative h-44 shrink-0 md:h-auto">
            <Image src={item.image} alt="" fill sizes="(min-width: 768px) 40vw, 100vw" className="object-cover" />
            <span aria-hidden="true" className="absolute top-2.5 left-1/2 h-1 w-10 -translate-x-1/2 rounded-full bg-cream-50/80 md:hidden" />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:px-10 md:py-10">
            <div className="flex items-start justify-between gap-4">
              {item.kind === "package" ? (
                <div className="space-y-2">
                  <PackageMark />
                  {item.label && <p className="eyebrow">{item.label}</p>}
                </div>
              ) : (
                <p className="eyebrow">60 minutes · {item.price}</p>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="-mt-2 -mr-2 rounded-full p-2 text-stone-500 transition-colors hover:bg-cream-200 hover:text-forest-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <h3 id="detail-title" className="mt-1 font-display text-4xl leading-[1.05] font-light text-forest-800 md:text-5xl">
              {item.name}
            </h3>
            {item.description && <p className="mt-4 leading-relaxed text-stone-600">{item.description}</p>}

            {item.kind === "treatment" ? (
              <TreatmentBody item={item} onBook={onBook} />
            ) : (
              <PackageBody item={item} phone={phone} whatsapp={whatsapp} />
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}

function Points({ title, points }: { title: string; points: string[] }) {
  if (points.length === 0) return null;
  return (
    <>
      <p className="eyebrow mt-7">{title}</p>
      <ul className="mt-2">
        {points.map((point) => (
          <li key={point} className="flex gap-3 border-b border-cream-200 py-3 text-forest-900">
            <span aria-hidden="true" className="text-gold-500">
              ✦
            </span>
            {point}
          </li>
        ))}
      </ul>
    </>
  );
}

function TreatmentBody({
  item,
  onBook,
}: {
  item: Extract<MenuItem, { kind: "treatment" }>;
  onBook?: (id: string) => void;
}) {
  return (
    <>
      <Points title="What to expect" points={item.expect} />
      <div className="mt-7">
        {onBook ? (
          <button type="button" className="btn-primary w-full sm:w-auto" onClick={() => onBook(item.id)}>
            Book this treatment
          </button>
        ) : (
          <Link href={`/book?service=${item.id}`} className="btn-primary w-full sm:w-auto">
            Book this treatment
          </Link>
        )}
      </div>
    </>
  );
}

function PackageBody({
  item,
  phone,
  whatsapp,
}: {
  item: Extract<MenuItem, { kind: "package" }>;
  phone: string;
  whatsapp: string;
}) {
  return (
    <>
      <Points title="What's included" points={item.includes} />
      <p className="mt-6 font-display text-3xl text-forest-900">{item.price}</p>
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
            href={whatsappHref(whatsapp, reserveMessage(item.name))}
            target="_blank"
            rel="noopener noreferrer"
            className="btn flex-1 border border-[#1f8f4e]/30 text-[#17703d] hover:bg-[#1f8f4e]/5"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            WhatsApp
          </a>
        )}
      </div>
    </>
  );
}
