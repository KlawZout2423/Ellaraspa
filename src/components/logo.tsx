export function LeafMark({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
      <path
        d="M16 3c6 5 9 10.5 9 15.5A9 9 0 0 1 16 28a9 9 0 0 1-9-9.5C7 13.5 10 8 16 3Z"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path d="M16 9v19M16 15l-4-3M16 20l5-4" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className={`flex items-center gap-2 ${light ? "text-cream-50" : "text-forest-800"}`}>
      <LeafMark className="h-7 w-7 text-gold-500" />
      <span className="font-display text-2xl tracking-wide">Elara</span>
    </span>
  );
}
