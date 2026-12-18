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
