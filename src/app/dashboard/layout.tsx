import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { requireStaff } from "@/lib/auth";
import { logout } from "../login/actions";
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
        <div className="flex items-center justify-between px-5 pt-5 pb-3 lg:pb-6">
          <Link href="/dashboard">
            <Logo light />
          </Link>
          <form action={logout} className="lg:hidden">
            <button type="submit" className="text-xs text-cream-300/80 hover:text-gold-300">
              Sign out
            </button>
          </form>
        </div>
        <div className="px-3 pb-3 lg:flex-1">
          <Suspense fallback={<div className="h-9" />}>
            <StaffNav />
          </Suspense>
        </div>
        <Suspense fallback={null}>
          <StaffFooter />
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
  return (
    <div className="hidden border-t border-white/10 px-5 py-4 text-sm lg:block">
      <p className="truncate text-cream-50">{staff.fullName}</p>
      <p className="text-xs text-cream-300/70 capitalize">{staff.role}</p>
      <div className="mt-3 flex gap-4 text-xs">
        <Link href="/" className="text-cream-300/80 hover:text-gold-300">
          View site
        </Link>
        <form action={logout}>
          <button type="submit" className="text-cream-300/80 hover:text-gold-300">
            Sign out
          </button>
        </form>
      </div>
    </div>
  );
}
