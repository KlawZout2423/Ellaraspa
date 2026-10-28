// Date helpers that work in the spa's timezone regardless of where the server runs.
// Dates are passed around as "YYYY-MM-DD" strings in spa-local time.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isDateString(value: unknown): value is string {
  return typeof value === "string" && DATE_RE.test(value) && !Number.isNaN(Date.parse(value));
}

/** Current time in ms. Server Components render once per request, so reading the clock is safe there. */
export function nowMs(): number {
  return Date.now();
}

export function todayIn(timeZone: string, now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function offsetMs(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(at);
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

/** The UTC instant of `hour:00` on a spa-local date. */
export function zonedToUtc(date: string, hour: number, timeZone: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d, hour);
  return new Date(guess - offsetMs(new Date(guess), timeZone));
}

/** [start, end) of a spa-local day as ISO strings, for database range queries. */
export function dayRange(date: string, timeZone: string): [string, string] {
  return [
    zonedToUtc(date, 0, timeZone).toISOString(),
    zonedToUtc(addDays(date, 1), 0, timeZone).toISOString(),
  ];
}

export function localDateOf(iso: string, timeZone: string): string {
  return todayIn(timeZone, new Date(iso));
}

export function localHourOf(iso: string, timeZone: string): number {
  const h = new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", hour: "2-digit" }).format(
    new Date(iso),
  );
  return Number(h);
}

export function formatTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(iso));
}

export function formatHour(hour: number): string {
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h}:00 ${hour < 12 || hour === 24 ? "am" : "pm"}`;
}

export function formatDate(
  value: string,
  timeZone: string,
  style: "long" | "short" = "long",
): string {
  const date = DATE_RE.test(value) ? new Date(`${value}T12:00:00Z`) : new Date(value);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: DATE_RE.test(value) ? "UTC" : timeZone,
    weekday: style === "long" ? "long" : "short",
    day: "numeric",
    month: style === "long" ? "long" : "short",
    year: style === "long" ? "numeric" : undefined,
  }).format(date);
}
