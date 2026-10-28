"use client";

import { usePathname, useRouter } from "next/navigation";

export function DatePicker({ value }: { value: string }) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <input
      type="date"
      aria-label="Go to date"
      className="field w-auto py-2"
      value={value}
      onChange={(e) => e.target.value && router.push(`${pathname}?date=${e.target.value}`)}
    />
  );
}
