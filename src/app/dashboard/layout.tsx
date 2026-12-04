import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { requireStaff } from "@/lib/auth";
import { logout } from "../login/actions";
import { AlertsPanel } from "./alerts-panel";
import { SoundToggle } from "./booking-alerts";
import { DashboardNav } from "./nav";

export const metadata: Metadata = {
  title: { default: "Dashboard", template: "%s · Elara Dashboard" },
  robots: { index: false },
};

export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  return (
    <div className="flex flex-1 flex-col lg:flex-row">
      <aside
        style={{ viewTransitionName: "dash-sidebar" }}
        className="bg-forest-950 text-cream-100 lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-60 lg:shrink-0 lg:flex-col">
        <Suspense
          fallback={
            <div className="flex items-center justify-between px-5 pt-5 pb-3 lg:pb-6">
              <Link href="/dashboard">
                <Logo light />
              </Link>
            </div>
          }
        >
          <AlertsPanel>
            <div className="flex items-center justify-between px-5 pt-5 pb-3 lg:pb-6">
              <Link href="/dashboard">
                <Logo light />
              </Link>
              <div className="flex items-center gap-1 lg:hidden">
                <SoundToggle />
                <form action={logout}>
                  <button type="submit" className="text-xs text-cream-300/80 hover:text-gold-300">
                    Sign out
                  </button>
                </form>
              </div>
            </div>
            <div className="px-3 pb-3 lg:flex-1">
              <Suspense fallback={<div className="h-9" />}>
                <StaffNav />
              </Suspense>
            </div>
            <Suspense fallback={null}>
              <StaffFooter />
            </Suspense>
          </AlertsPanel>
        </Suspense>
      </aside>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

async function StaffNav() {
  const staff = await requireStaff();
  return <DashboardNav role={staff.role} />;
}

async function StaffFooter() {
  const staff = await requireStaff();
  const initials = staff.fullName
    .split(" ")
    .map((n) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="hidden border-t border-white/10 p-4 lg:block">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-forest-800 font-display text-sm font-semibold text-gold-300 ring-1 ring-gold-400/30">
          {initials || "E"}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-cream-50">{staff.fullName}</p>
          <span
            className={`inline-block rounded px-1.5 py-0.2 text-[10px] font-semibold tracking-wider uppercase ${
              staff.role === "owner"
                ? "bg-gold-500/20 text-gold-300"
                : "bg-forest-800 text-cream-200"
            }`}
          >
            {staff.role}
          </span>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-white/5 pt-3 text-xs">
        <Link
          href="/"
          target="_blank"
          className="inline-flex items-center gap-1 text-cream-300/70 hover:text-gold-300"
        >
          View site ↗
        </Link>
        <div className="flex items-center gap-1">
          <SoundToggle />
          <form action={logout}>
            <button
              type="submit"
              className="cursor-pointer text-cream-300/70 hover:text-red-300"
            >
              Sign out
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
