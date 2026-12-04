import { paymentLabel, paymentStyle, STATUS_LABEL, STATUS_STYLE } from "@/lib/format";
import type { PaymentStatus } from "@/lib/payment";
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
    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-cream-200/90 bg-white/80 px-5 py-5 backdrop-blur-xs sm:px-8">
      <div>
        <h1 className="font-display text-2xl font-normal tracking-tight text-forest-950 sm:text-3xl">
          {title}
        </h1>
        {description && <div className="mt-1 text-xs text-stone-500 sm:text-sm">{description}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

const STATUS_DOT: Record<BookingStatus, string> = {
  confirmed: "bg-forest-600",
  arrived: "bg-amber-500 animate-pulse",
  completed: "bg-gold-500",
  cancelled: "bg-stone-400",
  no_show: "bg-red-600",
};

export function StatusBadge({ status }: { status: BookingStatus }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${STATUS_STYLE[status]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[status]}`} />
      {STATUS_LABEL[status]}
    </span>
  );
}

export function PaymentBadge({
  status,
  paymentRequired = false,
}: {
  status: PaymentStatus;
  paymentRequired?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs ring-1 ring-inset ${paymentStyle(status, paymentRequired)}`}
    >
      {paymentLabel(status, paymentRequired)}
    </span>
  );
}

export function PanelSkeleton({ className = "h-64" }: { className?: string }) {
  return <div className={`card skeleton ${className}`} />;
}
