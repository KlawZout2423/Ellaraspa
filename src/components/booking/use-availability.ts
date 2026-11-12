"use client";

import { useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import { getAvailability, getStaffAvailability } from "@/lib/booking-actions";
import { slotsForDate, stillBookable } from "@/lib/booking-days";
import type { Slot } from "@/lib/types";

/**
 * The free times for one date, kept fresh, plus the time a person has chosen from them.
 * Staff also see the hour under way, so they can book a walk-in into it.
 */
export function useAvailability(date: string, initialStart = "", forStaff = false) {
  const fetchSlots = forStaff ? getStaffAvailability : getAvailability;
  const [loaded, setLoaded] = useState<{ date: string; slots: Slot[] } | null>(null);
  const [error, setError] = useState("");
  const [startAt, setStartAt] = useState(initialStart);
  const [loading, startLoading] = useTransition();
  const requestId = useRef(0);

  // Keeps the chosen time only if it is still free.
  function show(found: Slot[], forDate: string) {
    const now = Date.now();
    const future = found.filter((s) => stillBookable(s.start, now, forStaff));
    setLoaded({ date: forDate, slots: future });
    setError("");
    setStartAt((current) => (future.some((s) => s.start === current && s.remaining > 0) ? current : ""));
  }

  function load(forDate: string) {
    const id = ++requestId.current;
    startLoading(async () => {
      const res = await fetchSlots(forDate);
      if (id !== requestId.current) return;
      if (res.ok) {
        show(res.slots, forDate);
      } else {
        setLoaded({ date: forDate, slots: [] });
        setError(res.error);
      }
    });
  }

  const loadForDate = useEffectEvent(load);

  // Quietly drops hours that pass or fill up while the page is open.
  const refreshQuietly = useEffectEvent((forDate: string) => {
    if (document.hidden) return;
    const id = requestId.current;
    fetchSlots(forDate)
      .then((res) => {
        if (res.ok && id === requestId.current) show(res.slots, forDate);
      })
      .catch(() => {});
  });

  useEffect(() => {
    loadForDate(date);
    const timer = setInterval(() => refreshQuietly(date), 60_000);
    return () => clearInterval(timer);
  }, [date]);

  const slots = slotsForDate(loaded, date);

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
