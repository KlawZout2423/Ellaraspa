import type { Metadata } from "next";
import { Suspense } from "react";
import { telHref } from "@/lib/contact";
import { getSettings } from "@/lib/data";
import { TERMS_SECTIONS, TERMS_UPDATED } from "@/lib/terms";

export const metadata: Metadata = {
  title: "Terms & Conditions",
  description: "The house rules for booking and visiting Elara Spa & Wellness Center.",
};

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-2xl px-5 py-16">
      <h1 className="font-display text-4xl text-forest-900">
        Terms &amp; <em className="text-gold-600">Conditions</em>
      </h1>
      <p className="mt-2 text-sm text-stone-500">Last updated {TERMS_UPDATED}</p>
      <div className="mt-8 space-y-8 text-stone-700">
        {TERMS_SECTIONS.map((section, i) => (
          <section key={section.title}>
            <h2 className="mb-2 font-display text-2xl text-forest-900">
              {i + 1}. {section.title}
            </h2>
            <p>{section.body}</p>
          </section>
        ))}
        <Suspense fallback={null}>
          <Contact />
        </Suspense>
      </div>
    </div>
  );
}

async function Contact() {
  const s = await getSettings();
  return (
    <section>
      <h2 className="mb-2 font-display text-2xl text-forest-900">Contact us</h2>
      <p>
        {s.spa_name}
        {s.address && `, ${s.address}`}
        {[s.phone, s.phone_alt].filter(Boolean).map((phone) => (
          <span key={phone}>
            {" · "}
            <a href={telHref(phone)} className="underline">
              {phone}
            </a>
          </span>
        ))}
      </p>
    </section>
  );
}
