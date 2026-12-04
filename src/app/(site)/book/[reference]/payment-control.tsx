"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { getPaymentStatus, startBookingPayment } from "@/lib/booking-actions";
import { friendlyError } from "@/lib/format";
import type { PaymentStatus } from "@/lib/payment";

type Props = {
  reference: string;
  status: PaymentStatus;
  showCheck: boolean;
};

/** Public buttons for a held checkout. They never receive credentials or transaction ids. */
export function PaymentControl({ reference, status, showCheck }: Props) {
  const router = useRouter();
  const [notice, setNotice] = useState("");
  const [busy, startBusy] = useTransition();

  function checkStatus() {
    startBusy(async () => {
      try {
        const result = await getPaymentStatus(reference);
        if (!result.ok) {
          setNotice(result.error);
          return;
        }
        setNotice(result.message);
        if (result.status !== status) router.refresh();
      } catch {
        setNotice("Couldn't check the payment status. Please try again in a moment.");
      }
    });
  }

  function pay() {
    startBusy(async () => {
      try {
        const result = await startBookingPayment(reference);
        if (!result.ok) {
          setNotice(result.error);
          return;
        }
        if (result.status === "paid") {
          setNotice(result.message);
          router.refresh();
          return;
        }
        const checkoutUrl = result.checkoutUrl;
        if (!checkoutUrl) {
          setNotice(friendlyError({ message: "PAYMENT_START_FAILED" }));
          return;
        }
        window.location.assign(checkoutUrl);
      } catch {
        setNotice(friendlyError({ message: "PAYMENT_START_FAILED" }));
      }
    });
  }

  return (
    <div className="border-t border-cream-200 p-6">
      <div className="flex flex-wrap gap-3">
        {showCheck && (
          <button type="button" className="btn-outline" disabled={busy} onClick={checkStatus}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Check payment status
          </button>
        )}
        <button type="button" className="btn-primary" disabled={busy} onClick={pay}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          Pay now
        </button>
      </div>
      {notice && <p role="status" className="mt-3 text-sm text-stone-600">{notice}</p>}
    </div>
  );
}
