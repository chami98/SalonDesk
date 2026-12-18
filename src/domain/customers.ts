import { z } from "zod";
import type { Tx } from "@/db";
import { toLkMobile } from "@/lib/phone";
import { DomainError } from "./errors";
import { authorize, type Actor } from "./permissions";

export const customerInput = z.object({
  id: z.uuid(),
  name: z.string().trim().max(80).default(""),
  phone: z.string().trim().max(20).default(""),
  notes: z.string().trim().max(500).optional(),
  consent: z.boolean().optional(),
});

/**
 * Creates or updates a customer. A phone number identifies a person, so a second
 * record with the same number (say from another device) resolves to the first.
 */
export async function upsertCustomer(tx: Tx, actor: Actor, input: z.input<typeof customerInput>): Promise<string> {
  authorize(actor, "booking.manage");
  const data = customerInput.parse(input);
  const phone = data.phone ? toLkMobile(data.phone) : null;
  if (data.phone && !phone) throw new DomainError("invalid");
  if (!phone && !data.name) throw new DomainError("invalid");

  const consent =
    data.consent === undefined
      ? {}
      : data.consent
        ? { consentAt: new Date(), consentSource: "staff", optedOutAt: null }
        : { consentAt: null, consentSource: null };
  const existing =
    (await tx.customer.findUnique({ where: { id: data.id } })) ??
    (phone ? await tx.customer.findUnique({ where: { tenantId_phone: { tenantId: actor.ctx.tenantId, phone } } }) : null);

  if (existing) {
    await tx.customer.update({
      where: { id: existing.id },
      data: {
        name: data.name || existing.name,
        phone: phone ?? existing.phone,
        notes: data.notes ?? existing.notes,
        ...consent,
      },
    });
    return existing.id;
  }
  await tx.customer.create({
    data: { id: data.id, tenantId: actor.ctx.tenantId, name: data.name, phone, notes: data.notes, ...consent },
  });
  return data.id;
}
