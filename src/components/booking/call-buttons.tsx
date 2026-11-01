import { Phone } from "lucide-react";
import { telHref } from "@/lib/contact";

/** "Book by phone" on the first screen: each number is a button that starts the call. */
export function CallCard({ phones }: { phones: string[] }) {
  if (phones.length === 0) return null;
  return (
    <div className="rounded-2xl bg-gradient-to-br from-forest-900 to-forest-950 p-4 text-cream-50">
      <p className="font-display text-2xl leading-tight">Prefer to book by phone?</p>
      <p className="mt-0.5 text-sm text-cream-200">Call us and we&apos;ll book it for you.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {phones.map((number) => (
          <a
            key={number}
            href={telHref(number)}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full border border-gold-400 px-4 text-sm font-medium tracking-wide whitespace-nowrap text-gold-300 transition duration-300 ease-soft hover:bg-gold-300 hover:text-forest-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-300 active:scale-[0.97]"
          >
            <Phone className="h-4 w-4" aria-hidden="true" />
            {number}
          </a>
        ))}
      </div>
    </div>
  );
}

/** A quiet "call us" button for the later screens. */
export function HelpPill({ phone }: { phone?: string }) {
  if (!phone) return null;
  return (
    <a
      href={telHref(phone)}
      className="flex min-h-11 items-center gap-2 rounded-full border border-forest-800/30 bg-white py-1.5 pr-4 pl-1.5 text-sm text-forest-800 transition duration-300 ease-soft hover:border-forest-800/60 hover:bg-forest-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 active:scale-[0.98]"
    >
      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gold-100 text-gold-600">
        <Phone className="h-4 w-4" aria-hidden="true" />
      </span>
      Need help? Call us
      <span className="ml-auto font-medium text-forest-900">{phone}</span>
    </a>
  );
}
