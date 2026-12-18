import { busyIntervals, overlaps, type Interval, type Timing } from "./booking-time";

export type StaffDay = {
  staffId: string;
  /** Working shift in minutes from midnight; null when off or on leave. */
  shift: Interval | null;
  busy: Interval[];
  /** The chosen services as this stylist does them; null if they cannot. */
  items: Timing[] | null;
};

export type Slot = { start: number; staffId: string };

export const SLOT_STEP = 15;

/**
 * Start times that fit inside opening hours and a stylist's shift without
 * touching their other work. One entry per time: the least loaded stylist wins.
 */
export function freeSlots(open: Interval | null, staff: StaffDay[], notBefore = 0): Slot[] {
  if (!open) return [];
  const load = (s: StaffDay) => s.busy.reduce((n, b) => n + b.to - b.from, 0);
  const ordered = [...staff].sort((a, b) => load(a) - load(b));
  const slots = new Map<number, string>();
  for (const s of ordered) {
    if (!s.shift || !s.items?.length) continue;
    const { intervals, total } = busyIntervals(s.items);
    const from = Math.max(open.from, s.shift.from, notBefore);
    const to = Math.min(open.to, s.shift.to);
    for (let start = Math.ceil(from / SLOT_STEP) * SLOT_STEP; start + total <= to; start += SLOT_STEP) {
      if (slots.has(start)) continue;
      const clash = intervals.some((i) => s.busy.some((b) => overlaps({ from: start + i.from, to: start + i.to }, b)));
      if (!clash) slots.set(start, s.staffId);
    }
  }
  return [...slots].map(([start, staffId]) => ({ start, staffId })).sort((a, b) => a.start - b.start);
}
