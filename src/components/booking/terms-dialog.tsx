"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { TERMS_SECTIONS, TERMS_UPDATED } from "@/lib/terms";

/** The full terms as a pop-up on the booking screen: read, then agree, or tap outside to close. */
export function TermsDialog({
  open,
  onClose,
  onAgree,
}: {
  open: boolean;
  onClose: () => void;
  onAgree: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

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
      aria-labelledby="terms-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="m-auto w-[calc(100%-2rem)] max-w-xl rounded-3xl bg-cream-50 p-0 text-forest-950 shadow-2xl backdrop:bg-forest-950/60"
    >
      <div className="flex max-h-[85vh] flex-col">
        <div className="flex items-start justify-between gap-4 border-b border-cream-200 px-6 py-4">
          <div>
            <h2 id="terms-title" className="font-display text-3xl text-forest-900">
              Terms &amp; <em className="text-gold-600">Conditions</em>
            </h2>
            <p className="text-xs text-stone-500">Last updated {TERMS_UPDATED}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-forest-800 transition hover:bg-forest-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <div className="space-y-5 overflow-y-auto px-6 py-5 text-sm text-stone-700">
          {TERMS_SECTIONS.map((section, i) => (
            <section key={section.title}>
              <h3 className="font-display text-xl text-forest-900">
                {i + 1}. {section.title}
              </h3>
              <p className="mt-1">{section.body}</p>
            </section>
          ))}
        </div>
        <div className="flex flex-wrap gap-3 border-t border-cream-200 px-6 py-4">
          <button type="button" onClick={onAgree} className="btn-primary flex-1">
            I agree
          </button>
          <button type="button" onClick={onClose} className="btn-outline">
            Close
          </button>
        </div>
      </div>
    </dialog>
  );
}
