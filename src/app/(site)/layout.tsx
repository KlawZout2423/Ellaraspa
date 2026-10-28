import Link from "next/link";
import { Suspense } from "react";
import { Clock, Mail, MapPin, Phone } from "lucide-react";
import { ContactFab } from "@/components/contact-fab";
import { Logo } from "@/components/logo";
import { SiteHeader } from "@/components/site-header";
import { HeaderLinks, HeaderNav, MobileTabBar } from "@/components/site-nav";
import { telHref } from "@/lib/contact";
import { getSettings } from "@/lib/data";
import { formatHour } from "@/lib/time";

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SiteHeader>
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 transition-[padding] duration-500 ease-soft group-data-[scrolled=true]:py-2.5">
          <Link href="/" aria-label="Elara Spa home">
            <Logo />
          </Link>
          <Suspense fallback={<HeaderLinks />}>
            <HeaderNav />
          </Suspense>
        </div>
      </SiteHeader>
      <main className="flex-1 pb-16 md:pb-0">{children}</main>
      <footer className="bg-forest-950 pb-28 text-cream-200 md:pb-0">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Logo light />
            <p className="mt-3 text-sm text-cream-300/80">Rest, restore, return to yourself.</p>
          </div>
          <div className="text-sm">
            <p className="eyebrow mb-3 text-gold-400">Explore</p>
            <ul className="space-y-2">
              {[
                ["/#treatments", "Treatments"],
                ["/book", "Book an appointment"],
                ["/my-booking", "Check my booking"],
                ["/about", "About us"],
                ["/location", "Location & hours"],
              ].map(([href, label]) => (
                <li key={href}>
                  <Link href={href} className="hover:text-gold-300">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <Suspense fallback={null}>
            <FooterDetails />
          </Suspense>
        </div>
        <div className="border-t border-white/10 py-5 text-center text-xs text-cream-300/70">
          © Elara Spa ·{" "}
          <Link href="/login" className="hover:text-gold-300">
            Staff login
          </Link>
        </div>
      </footer>
      <Suspense fallback={null}>
        <FloatingContact />
      </Suspense>
    </>
  );
}

async function FloatingContact() {
  const s = await getSettings();
  return (
    <>
      <ContactFab phone={s.phone} whatsapp={s.whatsapp} />
      <MobileTabBar phone={s.phone} />
    </>
  );
}

async function FooterDetails() {
  const s = await getSettings();
  return (
    <>
      <div className="text-sm">
        <p className="eyebrow mb-3 text-gold-400">Hours</p>
        <p className="flex items-start gap-2">
          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-gold-400" aria-hidden="true" />
          Every day
          <br />
          {formatHour(s.open_hour)} – {formatHour(s.close_hour)}
        </p>
      </div>
      <div className="space-y-2.5 text-sm">
        <p className="eyebrow mb-3 text-gold-400">Contact</p>
        {s.address && (
          <p className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gold-400" aria-hidden="true" />
            <Link href="/location" className="hover:text-gold-300">
              {s.address}
            </Link>
          </p>
        )}
        {s.phone && (
          <p className="flex items-center gap-2">
            <Phone className="h-4 w-4 shrink-0 text-gold-400" aria-hidden="true" />
            <a href={telHref(s.phone)} className="hover:text-gold-300">
              {s.phone}
            </a>
          </p>
        )}
        {s.email && (
          <p className="flex items-center gap-2">
            <Mail className="h-4 w-4 shrink-0 text-gold-400" aria-hidden="true" />
            <a href={`mailto:${s.email}`} className="hover:text-gold-300">
              {s.email}
            </a>
          </p>
        )}
      </div>
    </>
  );
}
