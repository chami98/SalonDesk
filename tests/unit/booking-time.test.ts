import { describe, expect, it } from "vitest";
import { freeSlots } from "@/lib/availability";
import { busyIntervals } from "@/lib/booking-time";
import { atMinutes, colomboDate, minutesInto } from "@/lib/time";
import { uuidv7 } from "@/lib/uuid";

const cut = { durationMin: 30, processingMin: 0, finishMin: 0, bufferMin: 0 };
const colour = { durationMin: 20, processingMin: 30, finishMin: 20, bufferMin: 10 };

describe("busy time", () => {
  it("leaves processing time free and counts cleanup", () => {
    expect(busyIntervals([colour])).toEqual({ intervals: [{ from: 0, to: 20 }, { from: 50, to: 80 }], starts: [0], total: 70 });
  });
  it("joins services done back to back", () => {
    expect(busyIntervals([cut, cut])).toEqual({ intervals: [{ from: 0, to: 60 }], starts: [0, 30], total: 60 });
  });
});

describe("free slots", () => {
  const open = { from: 540, to: 660 };
  const staff = { staffId: "a", shift: open, busy: [{ from: 570, to: 600 }], items: [cut] };
  it("avoids existing work and the end of the day", () => {
    expect(freeSlots(open, [staff]).map((s) => s.start)).toEqual([540, 600, 615, 630]);
  });
  it("fits work into another booking's processing gap", () => {
    const s = { ...staff, busy: [{ from: 540, to: 560 }, { from: 600, to: 620 }] };
    expect(freeSlots(open, [s]).map((x) => x.start)).toContain(570);
  });
  it("uses whichever stylist is free, and skips those off or unable", () => {
    const b = { ...staff, staffId: "b", busy: [] };
    expect(freeSlots(open, [staff, b]).find((s) => s.start === 570)?.staffId).toBe("b");
    expect(freeSlots(open, [{ ...b, shift: null }, { ...b, items: null }])).toEqual([]);
    expect(freeSlots(null, [b])).toEqual([]);
  });
});

it("works in Colombo time whatever the machine's zone", () => {
  expect(atMinutes("2026-12-19", 0).toISOString()).toBe("2026-12-18T18:30:00.000Z");
  expect(minutesInto("2026-12-19", atMinutes("2026-12-19", 615))).toBe(615);
  expect(colomboDate(new Date("2026-12-18T19:00:00Z"))).toBe("2026-12-19");
});

it("makes time-ordered ids", () => {
  expect(uuidv7(1000) < uuidv7(2000)).toBe(true);
  expect(uuidv7()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});
