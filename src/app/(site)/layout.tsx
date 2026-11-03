import Link from "next/link";
import { Suspense } from "react";
import { Mail, MapPin, Phone } from "lucide-react";
import { ContactFab } from "@/components/contact-fab";
import { HeaderLogo, Logo } from "@/components/logo";
import { SiteHeader } from "@/components/site-header";
import { HeaderLinks, HeaderNav, MobileTabBar } from "@/components/site-nav";
import { SocialLinks } from "@/components/social-links";
import { BRAND } from "@/lib/brand";
import { telHref } from "@/lib/contact";
import { getSettings } from "@/lib/data";

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SiteHeader>
        <div className="grid h-(--head) grid-cols-[auto_1fr_auto] items-center gap-4 px-4 sm:px-6 xl:grid-cols-[1fr_auto_1fr] xl:px-11">
          <Suspense fallback={<HeaderLinks />}>
            <HeaderNav />
          </Suspense>
          <Link href="/" aria-label={`${BRAND.name} home`} className="order-first xl:order-none">
            <HeaderLogo />
          </Link>
          <div className="col-start-3 flex items-center justify-end gap-6">
            <Link
              href="/my-booking"
              className="hidden text-xs font-medium tracking-[0.14em] whitespace-nowrap uppercase transition-colors duration-300 hover:text-gold-500 xl:inline"
            >
              My booking
            </Link>
            <Suspense fallback={null}>
              <HeaderPhone />
            </Suspense>
            <Link
              href="/book"
              className="btn-lux-base border-current px-5 py-2.5 hover:border-gold-500 hover:bg-gold-500 hover:text-forest-950"
            >
              Book
            </Link>
          </div>
        </div>
      </SiteHeader>
      <main className="flex-1 pb-16 md:pb-0">{children}</main>
      <footer className="bg-forest-950 pb-28 text-cream-200 md:pb-0">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <Logo light />
            <p className="mt-4 font-display text-xl text-gold-300 italic">Relax · Rejuvenate · Restore.</p>
          </div>
          <div className="text-sm">
            <p className="eyebrow mb-3 text-gold-400">Explore</p>
            <ul className="space-y-2">
              {[
                ["/#treatments", "Treatments"],
                ["/#packages", "Packages"],
                ["/book", "Book an appointment"],
                ["/my-booking", "Check my booking"],
                ["/about", "About us"],
                ["/location", "Location"],
                ["/contact", "Contact"],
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
          © {BRAND.name} ·{" "}
          <Link href="/privacy" className="hover:text-gold-300">
            Privacy
          </Link>{" "}
          ·{" "}
          <Link href="/terms" className="hover:text-gold-300">
            Terms
          </Link>{" "}
          ·{" "}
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

async function HeaderPhone() {
  const s = await getSettings();
  if (!s.phone) return null;
  return (
    <a
      href={telHref(s.phone)}
      className="hidden text-xs font-medium tracking-[0.14em] transition-colors duration-300 hover:text-gold-500 xl:inline"
    >
      {s.phone}
    </a>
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
      {[s.phone, s.phone_alt].filter(Boolean).map((phone) => (
        <p key={phone} className="flex items-center gap-2">
          <Phone className="h-4 w-4 shrink-0 text-gold-400" aria-hidden="true" />
          <a href={telHref(phone)} className="hover:text-gold-300">
            {phone}
          </a>
        </p>
      ))}
      {s.email && (
        <p className="flex items-center gap-2">
          <Mail className="h-4 w-4 shrink-0 text-gold-400" aria-hidden="true" />
          <a href={`mailto:${s.email}`} className="hover:text-gold-300">
            {s.email}
          </a>
        </p>
      )}
      <SocialLinks settings={s} className="pt-1" linkClassName="hover:text-gold-300" />
    </div>
  );
}
