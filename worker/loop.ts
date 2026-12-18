import { processDue } from "@/domain/messaging";

const EVERY_MS = 5_000;
const state = globalThis as { salondeskWorker?: boolean };

/** Safe to run in more than one process: each message and reminder is claimed first. */
export function startWorker() {
  if (state.salondeskWorker) return;
  state.salondeskWorker = true;
  const tick = async () => {
    try {
      await processDue();
    } catch (e) {
      console.error("worker:", e instanceof Error ? e.message : e);
    }
    setTimeout(tick, EVERY_MS);
  };
  setTimeout(tick, EVERY_MS);
}
