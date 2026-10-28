import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Staff login", robots: { index: false } };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <div className="flex flex-1 items-center justify-center bg-forest-900 px-5 py-16">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Link href="/">
            <Logo light />
          </Link>
        </div>
        <div className="card p-8">
          <h1 className="font-display text-3xl text-forest-900">Staff sign in</h1>
          <p className="mt-1 mb-6 text-sm text-stone-500">For reception and management.</p>
          <Suspense fallback={<LoginForm />}>
            <FormWithNext searchParams={searchParams} />
          </Suspense>
        </div>
      </div>
    </div>
  );
}

async function FormWithNext({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { next } = await searchParams;
  return <LoginForm next={typeof next === "string" ? next : undefined} />;
}
