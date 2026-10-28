"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarCheck, CalendarPlus, Home, MapPin, Phone, Sparkles } from "lucide-react";
import { telHref } from "@/lib/contact";

const LINKS = [
  { href: "/#treatments", label: "Treatments" },
  { href: "/about", label: "About" },
  { href: "/location", label: "Location" },
  { href: "/my-booking", label: "My booking" },
];

export function HeaderNav() {
  return <HeaderLinks pathname={usePathname()} />;
}

/** The header links without active-state highlighting, for use as a loading fallback. */
export function HeaderLinks({ pathname = "" }: { pathname?: string }) {
  return (
    <nav className="flex items-center gap-1 text-sm">
      {LINKS.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          aria-current={pathname === l.href ? "page" : undefined}
          className={`hidden rounded-full px-3 py-2 md:inline ${
            pathname === l.href ? "bg-forest-50 text-forest-900" : "text-forest-800 hover:text-gold-600"
          }`}
        >
          {l.label}
        </Link>
      ))}
      <Link href="/book" className="btn-primary btn-sm ml-2">
        <CalendarPlus className="h-4 w-4" aria-hidden="true" />
        Book now
      </Link>
    </nav>
  );
}

/** Bottom tab bar on phones: big icons with labels, always one tap from a person. */
export function MobileTabBar({ phone }: { phone: string }) {
  const pathname = usePathname();
  const tabs = [
    { href: "/", label: "Home", icon: Home },
    { href: "/#treatments", label: "Treatments", icon: Sparkles },
    { href: "/book", label: "Book", icon: CalendarPlus, primary: true },
    { href: "/my-booking", label: "My booking", icon: CalendarCheck },
    phone
      ? { href: telHref(phone), label: "Call us", icon: Phone }
      : { href: "/location", label: "Find us", icon: MapPin },
  ];

  return (
    <nav
      aria-label="Main"
      style={{ viewTransitionName: "tab-bar" }}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-cream-200 bg-cream-50/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="grid grid-cols-5">
        {tabs.map(({ href, label, icon: Icon, primary }) => {
          const active = pathname === href;
          return (
            <li key={label}>
              <Link
                href={href}
                className={`relative flex flex-col items-center gap-1 py-2 text-[0.75rem] font-medium transition-colors duration-300 ${
                  active ? "text-forest-900" : "text-stone-600"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute bottom-0.5 h-1 w-1 rounded-full bg-gold-500 transition-all duration-500 ease-soft ${
                    active ? "scale-100 opacity-100" : "scale-0 opacity-0"
                  }`}
                />
                <span
                  className={`flex h-10 w-10 items-center justify-center rounded-full transition duration-300 ease-soft active:scale-90 ${
                    primary
                      ? "-mt-5 h-12 w-12 bg-forest-800 text-cream-50 shadow-lg shadow-forest-900/30"
                      : active
                        ? "bg-forest-100 text-forest-800"
                        : ""
                  }`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
