import { STATUS_LABEL, STATUS_STYLE } from "@/lib/format";
import type { BookingStatus } from "@/lib/types";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-cream-200 bg-white px-5 py-6 sm:px-8">
      <div>
        <h1 className="font-display text-3xl text-forest-900">{title}</h1>
        {description && <div className="mt-1 text-sm text-stone-500">{description}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatusBadge({ status }: { status: BookingStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${STATUS_STYLE[status]}`}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

export function PanelSkeleton({ className = "h-64" }: { className?: string }) {
  return <div className={`card animate-pulse bg-cream-100 ${className}`} />;
}
