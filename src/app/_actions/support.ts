"use server";

import { openTicket } from "@/domain/support";
import { run, text, type State } from "./run";

export async function ticketAction(_: State, f: FormData) {
  return run("reports.view", (w) => openTicket(w, { subject: text(f, "subject"), body: text(f, "body") }));
}
