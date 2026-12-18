import { z, ZodError } from "zod";
import { db, type Tx } from "@/db";
import { createBill, payBill, smsReceipt } from "./billing";
import { createBooking, moveBooking, setBookingStatus } from "./bookings";
import { upsertCustomer } from "./customers";
import { DomainError, isUniqueViolation } from "./errors";
import type { Actor } from "./permissions";

type Handler = (tx: Tx, actor: Actor, payload: never) => Promise<unknown>;

const handlers: Record<string, Handler> = {
  "booking.create": createBooking,
  "booking.move": moveBooking,
  "booking.status": setBookingStatus,
  "customer.save": upsertCustomer,
  "bill.create": createBill,
  "bill.payment": payBill,
  "receipt.sms": smsReceipt,
};

export const opInput = z.object({ opId: z.uuid(), type: z.string().max(40), payload: z.record(z.string(), z.unknown()) });
export type OpOutcome = { opId: string; ok: boolean; error?: string };

/**
 * Applies one client operation exactly once. The marker row is written in the
 * same transaction as the change, so a retry finds it and does nothing.
 */
export async function runOp(actor: Actor, op: z.infer<typeof opInput>): Promise<OpOutcome> {
  const { opId, type, payload } = op;
  const handler = handlers[type];
  if (!handler) return { opId, ok: false, error: "invalid" };
  const done = () => db.forContext(actor.ctx, (tx) => tx.appliedOp.findUnique({ where: { id: opId } }));
  if (await done()) return { opId, ok: true };
  try {
    await db.forContext(actor.ctx, async (tx) => {
      await tx.appliedOp.createMany({ data: { id: opId, type, tenantId: actor.ctx.tenantId, userId: actor.ctx.userId } });
      await handler(tx, actor, payload as never);
    });
    return { opId, ok: true };
  } catch (e) {
    // The same operation arriving twice at once: the other request did it.
    if (isUniqueViolation(e) && (await done())) return { opId, ok: true };
    if (e instanceof DomainError) return { opId, ok: false, error: e.code };
    if (e instanceof ZodError) return { opId, ok: false, error: "invalid" };
    if (isUniqueViolation(e)) return { opId, ok: false, error: "duplicate" };
    throw e;
  }
}
