"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import {
  BarChart3,
  BookOpen,
  Building2,
  Calendar,
  CalendarPlus,
  Contact,
  Gift,
  MessageSquare,
  Settings,
  Sparkles,
  Users,
} from "lucide-react";
import type { StaffRole } from "@/lib/types";
import { useBookingAlerts } from "./booking-alerts";

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  ownerOnly?: boolean;
  highlight?: boolean;
};

type NavGroup = {
  title: string;
  items: NavItem[];
};

const GROUPS: NavGroup[] = [
  {
    title: "Operations",
    items: [
      { href: "/dashboard", label: "Daily Schedule", icon: Calendar },
      { href: "/dashboard/bookings", label: "Bookings", icon: BookOpen },
      { href: "/dashboard/bookings/new", label: "New booking", icon: CalendarPlus, highlight: true },
    ],
  },
  {
    title: "Guest Experience",
    items: [
      { href: "/dashboard/customers", label: "Customers", icon: Contact },
      { href: "/dashboard/feedback", label: "Feedback", icon: MessageSquare },
    ],
  },
  {
    title: "Management",
    items: [
      { href: "/dashboard/reports", label: "Reports & Revenue", icon: BarChart3, ownerOnly: true },
      { href: "/dashboard/services", label: "Services & Prices", icon: Sparkles, ownerOnly: true },
      { href: "/dashboard/packages", label: "Packages", icon: Gift, ownerOnly: true },
      { href: "/dashboard/corporate", label: "Corporate Offers", icon: Building2, ownerOnly: true },
      { href: "/dashboard/staff", label: "Staff & Team", icon: Users, ownerOnly: true },
      { href: "/dashboard/settings", label: "Spa Settings", icon: Settings, ownerOnly: true },
    ],
  },
];

/** New paid bookings are cleared once staff actually open the bookings list. */
function UnreadBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  const label = `${count} unread new ${count === 1 ? "booking" : "bookings"}`;
  return (
    <span
      aria-label={label}
      title={label}
      className="ml-1 rounded-full bg-gold-500 px-1.5 py-0.5 text-[10px] leading-none font-bold text-forest-950"
    >
      {count > 9 ? "9+" : count}
    </span>
  );
}

export function DashboardNav({ role }: { role: StaffRole }) {
  const pathname = usePathname();
  const { unreadCount, markAllRead } = useBookingAlerts();

  useEffect(() => {
    if (pathname.startsWith("/dashboard/bookings")) markAllRead();
  }, [markAllRead, pathname]);

  const allItems = GROUPS.flatMap((g) => g.items).filter(
    (item) => role === "owner" || !item.ownerOnly,
  );

  const activeHref = allItems
    .filter((l) => pathname === l.href || pathname.startsWith(`${l.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <>
      {/* Mobile top scrollbar */}
      <nav className="-mx-2 flex gap-1 overflow-x-auto px-2 lg:hidden">
        {allItems.map(({ href, label, icon: Icon, highlight }) => {
          const isActive = href === activeHref;
          return (
            <Link
              key={href}
              href={href}
              aria-current={isActive ? "page" : undefined}
              className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition ${
                isActive
                  ? "bg-forest-800 text-gold-300 shadow-sm"
                  : highlight
                    ? "bg-gold-500/10 text-gold-300 hover:bg-gold-500/20"
                    : "text-cream-200/80 hover:bg-white/5 hover:text-cream-50"
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
              {href === "/dashboard/bookings" && <UnreadBadge count={unreadCount} />}
            </Link>
          );
        })}
      </nav>

      {/* Desktop intentional grouped sidebar */}
      <nav className="hidden space-y-6 lg:block">
        {GROUPS.map((group) => {
          const visibleItems = group.items.filter(
            (item) => role === "owner" || !item.ownerOnly,
          );
          if (visibleItems.length === 0) return null;

          return (
            <div key={group.title}>
              <p className="px-3 pb-2 text-[10px] font-semibold tracking-widest text-gold-400/60 uppercase">
                {group.title}
              </p>
              <div className="space-y-1">
                {visibleItems.map(({ href, label, icon: Icon, highlight }) => {
                  const isActive = href === activeHref;
                  return (
                    <Link
                      key={href}
                      href={href}
                      aria-current={isActive ? "page" : undefined}
                      className={`group flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-all ${
                        isActive
                          ? "border-l-2 border-gold-400 bg-forest-800/90 text-gold-300 shadow-sm"
                          : "text-cream-200/80 hover:bg-white/5 hover:text-cream-50"
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <Icon
                          className={`h-4 w-4 transition-colors ${
                            isActive
                              ? "text-gold-400"
                              : "text-cream-300/60 group-hover:text-gold-300"
                          }`}
                        />
                        {label}
                      </span>
                      {href === "/dashboard/bookings" ? (
                        <UnreadBadge count={unreadCount} />
                      ) : (
                        highlight && (
                          <span className="rounded bg-gold-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-gold-300">
                            New
                          </span>
                        )
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>
    </>
  );
}
