import { followUps } from "@/domain/feedback";
import { releaseUnpaid } from "@/domain/deposits";
import { processDue } from "@/domain/messaging";
import { renewalReminders } from "@/domain/subscriptions";

const EVERY_MS = 5_000;
let lastRenewals = 0;
const state = globalThis as { salondeskWorker?: boolean };

/** One pass over everything that is due. Errors are logged, never thrown. */
export async function runOnce(hourly: boolean) {
  try {
    await releaseUnpaid();
    await processDue();
    if (hourly) {
      await renewalReminders();
      await followUps();
    }
  } catch (e) {
    console.error("worker:", e instanceof Error ? e.message : e);
  }
}

/** Safe to run in more than one process: each message and reminder is claimed first. */
export function startWorker() {
  if (state.salondeskWorker) return;
  state.salondeskWorker = true;
  const tick = async () => {
    const hourly = Date.now() - lastRenewals > 3_600_000;
    if (hourly) lastRenewals = Date.now();
    await runOnce(hourly);
    setTimeout(tick, EVERY_MS);
  };
  setTimeout(tick, EVERY_MS);
}
