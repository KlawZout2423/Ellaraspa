"use client";

import Link from "next/link";
import type { RealtimePostgresChangesPayload, REALTIME_SUBSCRIBE_STATES } from "@supabase/supabase-js";
import { Bell, CheckCheck, Volume2, VolumeX, X } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  ALERT_COLUMNS,
  ALERT_LIMIT,
  ALERT_WINDOW_HOURS,
  addReadIds,
  countUnread,
  isPaidOnlineBooking,
  muteStorageKey,
  parseReadIds,
  readStorageKey,
  removeAlert,
  toBookingAlert,
  upsertAlert,
  type BookingAlert,
  type BookingAlertRow,
} from "@/lib/booking-alert-rules";
import { playChime, unlockAudio } from "@/lib/chime";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { formatDate, formatTime } from "@/lib/time";

type AlertsContextValue = {
  unreadCount: number;
  muted: boolean;
  toggleMuted: () => void;
  enableSound: () => void;
  markAllRead: () => void;
};

const AlertsContext = createContext<AlertsContextValue>({
  unreadCount: 0,
  muted: false,
  toggleMuted: () => {},
  enableSound: () => {},
  markAllRead: () => {},
});

export function useBookingAlerts(): AlertsContextValue {
  return useContext(AlertsContext);
}

/* ---------------------------------------------------------------------------
   localStorage, read through an external store so hydration never sets state
   in an effect and two dashboard tabs stay in step.
--------------------------------------------------------------------------- */

const listeners = new Map<string, Set<() => void>>();

function readStored(key: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  try {
    return window.localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeStored(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // A full or blocked localStorage only means the choice isn't remembered.
  }
  listeners.get(key)?.forEach((listener) => listener());
}

function subscribeStored(key: string, listener: () => void): () => void {
  let set = listeners.get(key);
  if (!set) {
    set = new Set();
    listeners.set(key, set);
  }
  set.add(listener);

  const onStorage = (event: StorageEvent) => {
    if (event.key === key) listener();
  };
  window.addEventListener("storage", onStorage);

  return () => {
    set.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function useStoredValue(key: string, fallback: string) {
  const subscribe = useCallback(
    (listener: () => void) => subscribeStored(key, listener),
    [key],
  );
  const getSnapshot = useCallback(() => readStored(key, fallback), [key, fallback]);
  const getServerSnapshot = useCallback(() => fallback, [fallback]);
  const value = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const setValue = useCallback((next: string) => writeStored(key, next), [key]);
  return [value, setValue] as const;
}

/* ---------------------------------------------------------------------------
   Provider
--------------------------------------------------------------------------- */

export function BookingAlertsProvider({
  children,
  initialAlerts,
  staffId,
  timezone,
}: {
  children: React.ReactNode;
  initialAlerts: BookingAlert[];
  staffId: string;
  timezone: string;
}) {
  const [alerts, setAlerts] = useState(initialAlerts);
  const [toastIds, setToastIds] = useState<string[]>([]);
  const [soundBlocked, setSoundBlocked] = useState(false);

  // A page load must never chime for alerts that were already waiting.
  const seen = useRef(new Set(initialAlerts.map((alert) => alert.id)));

  const readKey = readStorageKey(staffId);
  const muteKey = muteStorageKey(staffId);
  const [readRaw] = useStoredValue(readKey, "[]");
  const [muteRaw, setMuteRaw] = useStoredValue(muteKey, "0");

  const readIds = useMemo(() => parseReadIds(readRaw), [readRaw]);
  const muted = muteRaw === "1";
  const unreadCount = countUnread(alerts, readIds);

  const markRead = useCallback(
    (ids: string[]) => {
      const next = addReadIds(parseReadIds(readStored(readKey, "[]")), ids);
      writeStored(readKey, JSON.stringify(next));
    },
    [readKey],
  );

  const markAllRead = useCallback(() => {
    const next = addReadIds(
      parseReadIds(readStored(readKey, "[]")),
      alerts.map((alert) => alert.id),
    );
    writeStored(readKey, JSON.stringify(next));
  }, [alerts, readKey]);

  const enableSound = useCallback(() => {
    setMuteRaw("0");
    setSoundBlocked(false);
    void playChime().then((played) => {
      if (!played) setSoundBlocked(true);
    });
  }, [setMuteRaw]);

  const toggleMuted = useCallback(() => {
    if (muted) {
      enableSound();
    } else {
      setMuteRaw("1");
      setSoundBlocked(false);
    }
  }, [enableSound, muted, setMuteRaw]);

  // One subscription for the whole dashboard, mounted in the staff sidebar.
  useEffect(() => {
    const supabase = createBrowserSupabaseClient();
    let active = true;

    function announce(alert: BookingAlert) {
      if (seen.current.has(alert.id)) return;
      seen.current.add(alert.id);
      setToastIds((prev) => (prev.includes(alert.id) ? prev : [...prev, alert.id]).slice(-3));

      if (window.location.pathname.startsWith("/dashboard/bookings")) {
        markRead([alert.id]);
      }
      if (readStored(muteKey, "0") !== "1") {
        void playChime().then((played) => {
          if (active) setSoundBlocked(!played);
        });
      }
    }

    async function refresh() {
      const since = new Date(Date.now() - ALERT_WINDOW_HOURS * 60 * 60 * 1000).toISOString();
      const { data, error } = await supabase
        .from("bookings")
        .select(ALERT_COLUMNS)
        .eq("source", "online")
        .eq("status", "confirmed")
        .eq("payment_status", "paid")
        .gte("payment_paid_at", since)
        .order("payment_paid_at", { ascending: false })
        .limit(ALERT_LIMIT);
      if (!active || error) return;

      const recovered = ((data ?? []) as BookingAlertRow[]).map(toBookingAlert);
      for (const alert of recovered) seen.current.add(alert.id);
      setAlerts((prev) => {
        let next = prev;
        for (const alert of recovered) {
          if (!next.some((a) => a.id === alert.id)) next = upsertAlert(next, alert);
        }
        return next;
      });
    }

    const channel = supabase
      .channel(`booking-alerts:${staffId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "bookings" },
        (payload: RealtimePostgresChangesPayload<BookingAlertRow>) => {
          const row = payload.new as BookingAlertRow;
          if (!isPaidOnlineBooking(row)) {
            setAlerts((prev) => removeAlert(prev, row.id));
            return;
          }
          const alert = toBookingAlert(row);
          setAlerts((prev) => upsertAlert(prev, alert));
          announce(alert);
        },
      )
      .subscribe((status: REALTIME_SUBSCRIBE_STATES) => {
        // Re-read what arrived while the socket was down, without chiming again.
        if (status === "SUBSCRIBED") void refresh();
      });

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [markRead, muteKey, staffId]);

  // Browsers need a gesture before audio is allowed.
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true, passive: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  // Let a toast step aside on its own so a busy morning doesn't stack them up.
  useEffect(() => {
    if (toastIds.length === 0) return;
    const timer = window.setTimeout(() => {
      setToastIds((prev) => prev.slice(1));
    }, 12_000);
    return () => window.clearTimeout(timer);
  }, [toastIds]);

  const value = useMemo(
    () => ({ unreadCount, muted, toggleMuted, enableSound, markAllRead }),
    [enableSound, markAllRead, muted, toggleMuted, unreadCount],
  );

  const toasts = toastIds
    .map((id) => alerts.find((alert) => alert.id === id))
    .filter((alert): alert is BookingAlert => Boolean(alert));

  const dismiss = (id: string) => setToastIds((prev) => prev.filter((t) => t !== id));

  return (
    <AlertsContext.Provider value={value}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-3 bottom-3 z-50 flex flex-col items-end gap-2 sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-96"
      >
        {toasts.map((alert) => (
          <article
            key={alert.id}
            className="card pointer-events-auto w-full border-l-4 border-l-gold-500 bg-white p-4 shadow-xl shadow-forest-950/15"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gold-500/15 text-gold-600">
                  <Bell className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-forest-950">New paid booking</p>
                  <p className="truncate text-xs text-stone-500">{alert.customerName}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => dismiss(alert.id)}
                aria-label="Dismiss alert"
                className="-mr-1 -mt-1 rounded-full p-1.5 text-stone-400 transition hover:bg-cream-100 hover:text-forest-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2 text-sm text-forest-900">
              {alert.serviceName} · {formatDate(alert.startAt, timezone, "short")} at{" "}
              {formatTime(alert.startAt, timezone)}
            </p>
            <span className="mt-1.5 inline-flex rounded bg-forest-100 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-forest-800 uppercase">
              Paid
            </span>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Link
                href={`/dashboard/bookings/${alert.id}`}
                onClick={() => markRead([alert.id])}
                className="btn btn-primary btn-sm"
              >
                Open booking
              </Link>
              {soundBlocked && !muted && (
                <button type="button" onClick={enableSound} className="btn btn-outline btn-sm">
                  Enable sound
                </button>
              )}
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="inline-flex items-center gap-1 px-1 text-xs font-medium text-forest-700 hover:text-gold-600"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark all read
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </AlertsContext.Provider>
  );
}

/* ---------------------------------------------------------------------------
   Sound toggle
--------------------------------------------------------------------------- */

export function SoundToggle({ className = "" }: { className?: string }) {
  const { muted, toggleMuted } = useBookingAlerts();

  return (
    <button
      type="button"
      onClick={toggleMuted}
      aria-pressed={!muted}
      aria-label={muted ? "Turn on booking alert sound" : "Mute booking alert sound"}
      title={muted ? "Turn on alert sound" : "Mute alert sound"}
      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-cream-200/80 transition hover:bg-white/5 hover:text-gold-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 ${className}`}
    >
      {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
    </button>
  );
}
