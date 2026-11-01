"use client";

import { useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import { getAvailability } from "@/lib/booking-actions";
import type { Slot } from "@/lib/types";

/** The free times for one date, kept fresh, plus the time a person has chosen from them. */
export function useAvailability(date: string, initialStart = "") {
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [error, setError] = useState("");
  const [startAt, setStartAt] = useState(initialStart);
  const [loading, startLoading] = useTransition();
  const requestId = useRef(0);

  // Keeps the chosen time only if it is still free.
  function show(found: Slot[]) {
    const now = Date.now();
    const future = found.filter((s) => new Date(s.start).getTime() > now);
    setSlots(future);
    setError("");
    setStartAt((current) => (future.some((s) => s.start === current && s.remaining > 0) ? current : ""));
  }

  function load(forDate: string) {
    const id = ++requestId.current;
    startLoading(async () => {
      const res = await getAvailability(forDate);
      if (id !== requestId.current) return;
      if (res.ok) {
        show(res.slots);
      } else {
        setSlots([]);
        setError(res.error);
      }
    });
  }

  const loadForDate = useEffectEvent(load);

  // Quietly drops hours that pass or fill up while the page is open.
  const refreshQuietly = useEffectEvent((forDate: string) => {
    if (document.hidden) return;
    const id = requestId.current;
    getAvailability(forDate)
      .then((res) => {
        if (res.ok && id === requestId.current) show(res.slots);
      })
      .catch(() => {});
  });

  useEffect(() => {
    loadForDate(date);
    const timer = setInterval(() => refreshQuietly(date), 60_000);
    return () => clearInterval(timer);
  }, [date]);

  return {
    slots,
    openSlots: (slots ?? []).filter((s) => s.remaining > 0),
    error,
    loading,
    startAt,
    setStartAt,
    reload: () => load(date),
  };
}
