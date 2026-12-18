import { followUps } from "@/domain/feedback";
import { releaseUnpaid } from "@/domain/deposits";
import { processDue } from "@/domain/messaging";
import { renewalReminders } from "@/domain/subscriptions";

const EVERY_MS = 5_000;
let lastRenewals = 0;
const state = globalThis as { salondeskWorker?: boolean };

/** Safe to run in more than one process: each message and reminder is claimed first. */
export function startWorker() {
  if (state.salondeskWorker) return;
  state.salondeskWorker = true;
  const tick = async () => {
    try {
      await releaseUnpaid();
      await processDue();
      if (Date.now() - lastRenewals > 3_600_000) {
        lastRenewals = Date.now();
        await renewalReminders();
        await followUps();
      }
    } catch (e) {
      console.error("worker:", e instanceof Error ? e.message : e);
    }
    setTimeout(tick, EVERY_MS);
  };
  setTimeout(tick, EVERY_MS);
}
