import { z } from "zod";
import { addDays, colomboDate } from "./time";

export const PRESETS = ["today", "7", "30", "month", "custom"] as const;
export type Preset = (typeof PRESETS)[number];
export type Range = { preset: Preset; from: string; to: string };

/** Business dates, both ends included. Anything odd falls back to today. */
export function parseRange(params: { range?: string; from?: string; to?: string }, today = colomboDate()): Range {
  const preset = z.enum(PRESETS).catch("today").parse(params.range);
  const date = z.iso.date();
  if (preset === "7") return { preset, from: addDays(today, -6), to: today };
  if (preset === "30") return { preset, from: addDays(today, -29), to: today };
  if (preset === "month") return { preset, from: `${today.slice(0, 7)}-01`, to: today };
  if (preset === "custom" && date.safeParse(params.from).success && date.safeParse(params.to).success) {
    const [from, to] = [params.from!, params.to!].sort();
    // A year at most, so one request cannot load everything.
    return { preset, from: from! < addDays(to!, -366) ? addDays(to!, -366) : from!, to: to! };
  }
  return { preset: preset === "custom" ? "custom" : "today", from: today, to: today };
}
