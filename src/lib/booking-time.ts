// Shared by the server, the offline calendar and online booking.

export type Timing = { durationMin: number; processingMin: number; finishMin: number; bufferMin: number };

export type ServiceRule = Timing & { id: string; priceCents: number; priceFrom: boolean };
export type Override = { serviceId: string; staffId: string; offered: boolean; priceCents: number | null; durationMin: number | null };

/** The service as this stylist does it, or null if they do not. */
export function forStaff<T extends ServiceRule>(service: T, staffId: string, overrides: Override[]): T | null {
  const o = overrides.find((x) => x.serviceId === service.id && x.staffId === staffId);
  if (!o) return service;
  if (!o.offered) return null;
  return { ...service, priceCents: o.priceCents ?? service.priceCents, durationMin: o.durationMin ?? service.durationMin };
}

/** Minutes from the item's start to when the customer is finished (without cleanup). */
export const customerMinutes = (t: Timing) => t.durationMin + t.processingMin + t.finishMin;

export type Interval = { from: number; to: number };

/**
 * When the stylist is busy, in minutes from the booking start, for services done
 * one after another. Processing time is free; cleanup time is busy.
 */
export function busyIntervals(items: Timing[]): { intervals: Interval[]; starts: number[]; total: number } {
  const intervals: Interval[] = [];
  const starts: number[] = [];
  const add = (from: number, to: number) => {
    if (to <= from) return;
    const last = intervals.at(-1);
    if (last && from <= last.to) last.to = Math.max(last.to, to);
    else intervals.push({ from, to });
  };
  let at = 0;
  for (const item of items) {
    starts.push(at);
    add(at, at + item.durationMin);
    const resume = at + item.durationMin + item.processingMin;
    add(resume, resume + item.finishMin);
    at = resume + item.finishMin;
    add(at, at + item.bufferMin);
    at += item.bufferMin;
  }
  const lastBuffer = items.at(-1)?.bufferMin ?? 0;
  return { intervals, starts, total: at - lastBuffer };
}

export const overlaps = (a: Interval, b: Interval) => a.from < b.to && b.from < a.to;
