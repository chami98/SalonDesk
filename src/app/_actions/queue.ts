"use server";

import { joinQueue, moveInQueue } from "@/domain/queue";
import { colomboDate } from "@/lib/time";
import { run, text, type State } from "./run";

export async function joinAction(branchId: string, kind: "queue" | "waiting", _: State, f: FormData) {
  return run("queue.manage", (w) =>
    joinQueue(w, {
      branchId, kind, date: text(f, "date") || colomboDate(), name: text(f, "name"), phone: text(f, "phone"),
      serviceId: text(f, "serviceId") || null, staffId: text(f, "staffId") || null,
    }),
  );
}
export async function moveAction(id: string, status: "waiting" | "serving" | "done" | "left") {
  return run("queue.manage", (w) => moveInQueue(w, id, status));
}
