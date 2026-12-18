/** Today's date in Asia/Colombo as YYYY-MM-DD. */
export function colomboDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo" }).format(now);
}

/** "09:30" to minutes from midnight, or null. */
export function toMinutes(value: string): number | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (value === "24:00") return 1440;
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export function fromMinutes(min: number): string {
  const hh = String(Math.floor(min / 60) % 24).padStart(2, "0");
  return `${hh}:${String(min % 60).padStart(2, "0")}`;
}

// Sri Lanka has had no daylight saving since 2006, so the offset is fixed.
const OFFSET = "+05:30";
const DAY_MS = 86_400_000;

/** Instant of `minutes` after midnight on a Colombo calendar date. */
export function atMinutes(date: string, minutes: number): Date {
  return new Date(Date.parse(`${date}T00:00:00${OFFSET}`) + minutes * 60_000);
}

export function minutesInto(date: string, instant: string | Date): number {
  return Math.round((new Date(instant).getTime() - atMinutes(date, 0).getTime()) / 60_000);
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T12:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

export function weekdayOf(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay();
}

export function timeLabel(instant: string | Date): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Colombo", hour: "2-digit", minute: "2-digit" }).format(new Date(instant));
}
