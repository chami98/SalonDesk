import { z } from "zod";
import { db } from "@/db";
import { allow } from "@/db/throttle";
import { DomainError } from "./errors";
import { authorize, type Actor } from "./permissions";

export const ticketInput = z.object({ subject: z.string().trim().min(3).max(100), body: z.string().trim().min(3).max(2000) });

export async function openTicket(actor: Actor, input: z.input<typeof ticketInput>) {
  authorize(actor, "reports.view");
  const data = ticketInput.parse(input);
  if (!(await allow(`support:${actor.ctx.tenantId}`, 5, 86400))) throw new DomainError("tooMany");
  await db.forContext(actor.ctx, (tx) => tx.supportTicket.create({ data: { ...data, tenantId: actor.ctx.tenantId, createdBy: actor.ctx.userId } }));
}

export async function myTickets(actor: Actor) {
  authorize(actor, "reports.view");
  return db.forContext(actor.ctx, (tx) => tx.supportTicket.findMany({ orderBy: { createdAt: "desc" }, take: 30 }));
}
