import { MessageCircle, Phone } from "lucide-react";
import { telHref, whatsappHref } from "@/lib/contact";

/** Floating call / WhatsApp buttons, so anyone can reach a person in one tap. */
export function ContactFab({ phone, whatsapp }: { phone: string; whatsapp: string }) {
  if (!phone && !whatsapp) return null;
  return (
    <div
      style={{ viewTransitionName: "contact-fab" }}
      className="rise-in fixed right-4 bottom-24 z-40 flex flex-col gap-3 [animation-delay:800ms] md:right-6 md:bottom-6"
    >
      {whatsapp && (
        <a
          href={whatsappHref(whatsapp, "Hello Elara, I'd like to book a treatment.")}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat with us on WhatsApp"
          className="beacon-pulse group flex h-12 w-12 items-center justify-center rounded-full bg-[#1f8f4e] text-white shadow-lg shadow-black/20 transition hover:scale-105 active:scale-95 sm:h-14 sm:w-auto sm:gap-2 sm:px-4"
        >
          <MessageCircle className="h-6 w-6 transition-transform duration-300 group-hover:rotate-12" aria-hidden="true" />
          <span className="hidden text-sm font-medium sm:inline">WhatsApp</span>
        </a>
      )}
      {phone && (
        <a
          href={telHref(phone)}
          aria-label="Call the spa"
          className="hidden h-14 items-center gap-2 rounded-full bg-gold-500 px-4 text-forest-950 shadow-lg shadow-black/20 transition hover:scale-105 md:flex xl:hidden"
        >
          <Phone className="h-5 w-5" aria-hidden="true" />
          <span className="text-sm font-medium">Call us</span>
        </a>
      )}
    </div>
  );
}
