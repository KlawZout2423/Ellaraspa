import type { Metadata } from "next";
import { Suspense } from "react";
import { telHref } from "@/lib/contact";
import { getSettings } from "@/lib/data";

export const metadata: Metadata = {
  title: "Privacy",
  description: "How Elara Spa & Wellness Center looks after your personal details.",
};

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-2xl px-5 py-16">
      <h1 className="font-display text-4xl text-forest-900">Your privacy</h1>
      <div className="mt-8 space-y-8 text-stone-700">
        <Part title="What we collect">
          When you book, we ask for your name and phone number. Your email address and any notes are optional. We also
          keep the treatment, date and time you chose, and any feedback you send us.
        </Part>
        <Part title="Why we collect it">
          Only to arrange your appointment, contact you about it, and care for you during your visit. Please only put
          health details in your notes if we need them for your treatment, such as an allergy.
        </Part>
        <Part title="Who can see it">
          Our staff, through a private login. Your details are stored with our database provider, Supabase. If you give
          your email, it may be passed to our email provider to send your confirmation. We don&apos;t sell your details
          or use them for advertising.
        </Part>
        <Part title="WhatsApp and maps">
          If you message us on WhatsApp, or we message you there, WhatsApp&apos;s own privacy terms apply. Our contact
          page shows a map from Google.
        </Part>
        <Part title="Your choices">
          You can ask us to show you, correct or delete the details we hold about you. Ghana&apos;s Data Protection Act,
          2012 (Act 843) protects these rights.
        </Part>
        <Suspense fallback={null}>
          <Contact />
        </Suspense>
      </div>
    </div>
  );
}

function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 font-display text-2xl text-forest-900">{title}</h2>
      <p>{children}</p>
    </section>
  );
}

async function Contact() {
  const s = await getSettings();
  return (
    <Part title="Contact us">
      {s.spa_name}
      {s.address && `, ${s.address}`}
      {s.phone && (
        <>
          {" · "}
          <a href={telHref(s.phone)} className="underline">
            {s.phone}
          </a>
        </>
      )}
      {s.email && (
        <>
          {" · "}
          <a href={`mailto:${s.email}`} className="underline">
            {s.email}
          </a>
        </>
      )}
    </Part>
  );
}
