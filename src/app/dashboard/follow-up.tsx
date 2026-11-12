"use client";

import { useState, useTransition } from "react";
import { MessageCircle } from "lucide-react";
import type { ActionResult } from "@/lib/types";
import { markBooking, resolveRequest, setBookingStatus } from "./actions";

/** Opens WhatsApp with the message ready to send, and notes that staff have followed up (when given a field). */
export function WhatsAppButton({
  bookingId,
  href,
  field,
  children,
}: {
  bookingId?: string;
  href: string;
  field?: "acknowledged_at" | "reminded_at";
  children: React.ReactNode;
}) {
  const [, start] = useTransition();
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => {
        if (!bookingId || !field) return;
        start(async () => {
          await markBooking(bookingId, field);
        });
      }}
      className="btn btn-sm bg-[#1f8f4e] text-white hover:bg-[#17703d]"
    >
      <MessageCircle className="h-4 w-4" aria-hidden="true" />
      {children}
    </a>
  );
}

export function MarkSeenButton({ bookingId }: { bookingId: string }) {
  return <ActionButton label="Mark as seen" run={() => markBooking(bookingId, "acknowledged_at")} />;
}

/** Staff's answer to a guest's request. A change request is finished by moving the booking. */
export function RequestActions({
  requestId,
  bookingId,
  kind,
}: {
  requestId: string;
  bookingId: string;
  kind: "cancel" | "change";
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {kind === "cancel" ? (
        <ActionButton
          label="Cancel the booking"
          danger
          confirmText="Cancel this booking? The time will be freed for others."
          run={() => setBookingStatus(bookingId, "cancelled")}
        />
      ) : (
        <ActionButton label="Sorted, close request" run={() => resolveRequest(requestId, "done")} />
      )}
      <ActionButton label="Decline" run={() => resolveRequest(requestId, "declined")} />
    </div>
  );
}

function ActionButton({
  label,
  run,
  danger,
  confirmText,
}: {
  label: string;
  run: () => Promise<ActionResult>;
  danger?: boolean;
  confirmText?: string;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (confirmText && !window.confirm(confirmText)) return;
          start(async () => {
            const result = await run();
            setError(result.ok ? "" : result.error);
          });
        }}
        className={danger ? "btn btn-sm border border-red-200 text-red-700 hover:bg-red-50" : "btn-outline btn-sm"}
      >
        {label}
      </button>
      {error && (
        <span role="alert" className="text-xs text-red-700">
          {error}
        </span>
      )}
    </>
  );
}
