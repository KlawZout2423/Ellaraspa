"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { getStaffAvailability } from "@/lib/booking-actions";
import { therapistLabel } from "@/lib/format";
import { sessionActions } from "@/lib/session-actions";
import { addDays, formatTime } from "@/lib/time";
import type { ActionResult, Booking, BookingStatus, Slot, Therapist } from "@/lib/types";
import {
  addTherapistToBooking,
  assignTherapist,
  checkInBooking,
  refundAndCancelBooking,
  rescheduleBooking,
  setBookingStatus,
  updateBookingDetails,
} from "../../actions";

const NEW_THERAPIST = "__new";

function Feedback({ result }: { result: ActionResult | null }) {
  if (!result) return null;
  return result.ok ? (
    result.message ? <p className="text-sm text-forest-700">{result.message}</p> : null
  ) : (
    <p role="alert" className="text-sm text-red-700">
      {result.error}
    </p>
  );
}

type TherapistOption = Pick<Therapist, "id" | "full_name" | "active">;

export function StatusActions({
  id,
  status,
  started,
  therapistId,
  therapists,
  busyIds,
  isOwner,
  setByNote,
}: {
  id: string;
  status: BookingStatus;
  started: boolean;
  therapistId: string | null;
  /** Active therapists, plus the booking's own therapist even if switched off. */
  therapists: TherapistOption[];
  /** Therapists already with another guest at this hour. */
  busyIds: string[];
  isOwner: boolean;
  setByNote: string | null;
}) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  const [picked, setPicked] = useState(therapistId ?? "");
  const [newName, setNewName] = useState("");

  function run(action: () => Promise<ActionResult>, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    start(async () => setResult(await action()));
  }
  const change = (next: BookingStatus, confirmText?: string) => run(() => setBookingStatus(id, next), confirmText);

  if (status === "cancelled") {
    return <p className="text-sm text-stone-500">This booking was cancelled and can no longer be changed.</p>;
  }

  const actions = sessionActions(status, { started, isOwner });
  const live = status === "confirmed" || status === "arrived";
  const showPicker = live || isOwner;
  const pickedTherapist = picked !== "" && picked !== NEW_THERAPIST;
  const savedAndPicked = therapistId !== null && picked === therapistId;
  const hint = !pickedTherapist
    ? "Choose the therapist first."
    : !savedAndPicked
      ? "Save the therapist before marking the session completed."
      : null;

  return (
    <div className="space-y-3">
      {status === "arrived" && (
        <div className="flex items-center gap-2 rounded-lg bg-amber-50 p-3 text-xs font-medium text-amber-900 ring-1 ring-amber-200">
          <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
          Customer has arrived and checked in at reception. Session in progress or ready.
        </div>
      )}

      {showPicker && (
        <div className="space-y-2">
          <label className="label" htmlFor="therapist">
            Therapist
          </label>
          <div className="flex flex-wrap gap-2">
            <select
              id="therapist"
              className="field w-auto"
              value={picked}
              disabled={pending}
              onChange={(e) => {
                setPicked(e.target.value);
                setResult(null);
              }}
            >
              <option value="">Choose a therapist…</option>
              {therapists.map((t) => {
                const busy = busyIds.includes(t.id) && t.id !== therapistId;
                return (
                  <option key={t.id} value={t.id} disabled={busy}>
                    {therapistLabel(t)}
                    {busy ? " — busy at this time" : ""}
                  </option>
                );
              })}
              <option value={NEW_THERAPIST}>+ Add a new therapist</option>
            </select>
            {picked === NEW_THERAPIST ? (
              <>
                <input
                  className="field w-48"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Their name"
                  aria-label="New therapist's name"
                  maxLength={100}
                  disabled={pending}
                />
                <button
                  className="btn-outline btn-sm"
                  disabled={pending || newName.trim().length < 2}
                  onClick={() => run(() => addTherapistToBooking(id, newName))}
                >
                  Add
                </button>
              </>
            ) : (
              picked !== (therapistId ?? "") && (
                <button
                  className="btn-outline btn-sm"
                  disabled={pending}
                  onClick={() => run(() => assignTherapist(id, picked || null))}
                >
                  Save therapist
                </button>
              )
            )}
          </div>
          {setByNote && <p className="text-xs text-stone-500">{setByNote}</p>}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {status === "confirmed" && (
          <button
            className="btn btn-sm bg-forest-800 text-cream-50 hover:bg-forest-900 shadow-xs"
            disabled={pending || !pickedTherapist}
            onClick={() => run(() => checkInBooking(id, picked))}
          >
            ✓ Check in (Customer arrived)
          </button>
        )}

        {live && (
          <button
            className="btn-primary btn-sm"
            disabled={pending || !savedAndPicked}
            onClick={() => change("completed")}
          >
            Mark session completed
          </button>
        )}

        {actions.markNoShow && (
          <button
            className="btn-outline btn-sm text-red-600 hover:bg-red-50"
            disabled={pending}
            onClick={() => change("no_show")}
          >
            Mark no-show
          </button>
        )}

        {actions.undoNoShow && (
          <button
            className="btn-outline btn-sm"
            disabled={pending}
            onClick={() => change("confirmed", "Undo the no-show? The booking goes back to confirmed, ready to check in.")}
          >
            Undo no-show
          </button>
        )}

        {status === "arrived" && (
          <button className="btn-outline btn-sm" disabled={pending} onClick={() => change("confirmed")}>
            Revert to confirmed
          </button>
        )}

        {status === "completed" && isOwner && (
          <button className="btn-outline btn-sm" disabled={pending} onClick={() => change("confirmed")}>
            Back to confirmed
          </button>
        )}

        {status !== "completed" && (
          <button
            className="btn btn-sm border border-red-200 text-red-700 hover:bg-red-50"
            disabled={pending}
            onClick={() => change("cancelled", "Cancel this booking? The time will be freed for others.")}
          >
            Cancel booking
          </button>
        )}
      </div>
      {live && hint && <p className="text-xs text-stone-500">{hint}</p>}
      {actions.noShowNote && <p className="text-xs text-stone-500">{actions.noShowNote}</p>}
      <Feedback result={result} />
    </div>
  );
}

export function RescheduleForm({
  id,
  currentStart,
  currentDate,
  today,
  maxDaysAhead,
  timezone,
}: {
  id: string;
  currentStart: string;
  currentDate: string;
  today: string;
  maxDaysAhead: number;
  timezone: string;
}) {
  const [date, setDate] = useState(currentDate < today ? today : currentDate);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [startAt, setStartAt] = useState("");
  const [loading, startLoading] = useTransition();
  const [saving, startSaving] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);

  useEffect(() => {
    let current = true;
    startLoading(async () => {
      const res = await getStaffAvailability(date);
      if (!current) return;
      setSlots(res.ok ? res.slots.filter((s) => s.remaining > 0 && s.start !== currentStart) : []);
      setStartAt("");
    });
    return () => {
      current = false;
    };
  }, [date, currentStart]);

  function save() {
    startSaving(async () => setResult(await rescheduleBooking(id, startAt)));
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <input
          type="date"
          className="field w-auto"
          min={today}
          max={addDays(today, maxDaysAhead)}
          value={date}
          onChange={(e) => e.target.value && setDate(e.target.value)}
          aria-label="New date"
        />
        <select
          className="field w-auto"
          value={startAt}
          onChange={(e) => setStartAt(e.target.value)}
          disabled={loading || slots.length === 0}
          aria-label="New time"
        >
          <option value="">{loading ? "Loading…" : slots.length ? "Choose a time" : "No free times"}</option>
          {slots.map((s) => (
            <option key={s.start} value={s.start}>
              {formatTime(s.start, timezone)} ({s.remaining} free)
            </option>
          ))}
        </select>
        <button className="btn-primary btn-sm" disabled={!startAt || saving} onClick={save}>
          {saving ? "Moving…" : "Move booking"}
        </button>
      </div>
      <Feedback result={result} />
    </div>
  );
}

export function RefundControl({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);

  function refund() {
    if (
      !window.confirm("Refund this payment and cancel the booking? The time will be freed and the guest notified.")
    ) {
      return;
    }
    start(async () => setResult(await refundAndCancelBooking(id)));
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-stone-600">
        Hubtel returns the full price before the booking is cancelled and the guest is emailed.
      </p>
      <button
        className="btn btn-sm border border-red-200 text-red-700 hover:bg-red-50"
        disabled={pending}
        onClick={refund}
      >
        Refund &amp; cancel
      </button>
      <Feedback result={result} />
    </div>
  );
}

export function DetailsForm({ booking }: { booking: Booking }) {
  const [result, action, pending] = useActionState(updateBookingDetails, null);
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="id" value={booking.id} />
      <div>
        <label className="label" htmlFor="customer_name">
          Name
        </label>
        <input id="customer_name" name="customer_name" className="field" defaultValue={booking.customer_name} required />
      </div>
      <div>
        <label className="label" htmlFor="customer_phone">
          Phone
        </label>
        <input id="customer_phone" name="customer_phone" type="tel" className="field" defaultValue={booking.customer_phone} required />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="customer_email">
          Email
        </label>
        <input id="customer_email" name="customer_email" type="email" className="field" defaultValue={booking.customer_email ?? ""} />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="notes">
          Notes
        </label>
        <textarea id="notes" name="notes" className="field min-h-20" maxLength={500} defaultValue={booking.notes ?? ""} />
      </div>
      <div className="flex items-center gap-4 sm:col-span-2">
        <button className="btn-outline btn-sm" type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save details"}
        </button>
        <Feedback result={result} />
      </div>
    </form>
  );
}
