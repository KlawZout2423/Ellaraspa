"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { StaffRole } from "@/lib/types";

const LINKS: { href: string; label: string; ownerOnly?: boolean }[] = [
  { href: "/dashboard", label: "Schedule" },
  { href: "/dashboard/bookings", label: "Bookings" },
  { href: "/dashboard/bookings/new", label: "New booking" },
  { href: "/dashboard/feedback", label: "Feedback" },
  { href: "/dashboard/reports", label: "Reports", ownerOnly: true },
  { href: "/dashboard/services", label: "Services", ownerOnly: true },
  { href: "/dashboard/staff", label: "Staff", ownerOnly: true },
  { href: "/dashboard/settings", label: "Settings", ownerOnly: true },
];

export function DashboardNav({ role }: { role: StaffRole }) {
  const pathname = usePathname();
  const links = LINKS.filter((l) => role === "owner" || !l.ownerOnly);

  // The most specific link that matches the current path is the active one.
  const active = links
    .filter((l) => pathname === l.href || pathname.startsWith(`${l.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <nav className="-mx-2 flex gap-1 overflow-x-auto px-2 lg:mx-0 lg:flex-col lg:px-0">
      {links.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          aria-current={l.href === active ? "page" : undefined}
          className={`shrink-0 rounded-lg px-3 py-2 text-sm transition ${
            l.href === active
              ? "bg-forest-700 text-cream-50"
              : "text-cream-200/80 hover:bg-white/5 hover:text-cream-50"
          }`}
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
