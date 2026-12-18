import { z } from "zod";
import { db, identityDb, system, type TenantContext } from "@/db";
import { addDays, colomboDate } from "@/lib/time";
import { sms } from "@/providers/messaging";
import { checkout, paidInFull } from "@/providers/payhere";
import { onlinePaymentAvailable, platformMerchant, testPaymentAllowed } from "@/providers/payment";
import { storage } from "@/providers/storage";
import { audit } from "./audit";
import { entitlements, trialDays } from "./entitlements";
import { DomainError } from "./errors";
import { imageType, MAX_IMAGE_BYTES } from "./media";
import { authorize, type Actor } from "./permissions";

export const paymentInput = z.object({ planId: z.string().max(40), months: z.number().int().min(1).max(24) });

export async function overview(actor: Actor) {
  authorize(actor, "salon.manage");
  const plans = await identityDb.plan.findMany({ orderBy: { sortOrder: "asc" } });
  return db.forContext(actor.ctx, async (tx) => ({
    plans,
    current: await entitlements(tx, actor.ctx.tenantId),
    payments: await tx.subPayment.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
    deleteRequestedAt: (await tx.tenant.findUniqueOrThrow({ where: { id: actor.ctx.tenantId } })).deleteRequestedAt,
  }));
}

async function newPayment(actor: Actor, input: z.input<typeof paymentInput>, method: "slip" | "online", slipMime?: string) {
  authorize(actor, "salon.manage");
  const { planId, months } = paymentInput.parse(input);
  const plan = await identityDb.plan.findUnique({ where: { id: planId } });
  if (!plan) throw new DomainError("invalid");
  return db.forContext(actor.ctx, async (tx) => {
    if ((await tx.subPayment.count({ where: { status: "PENDING" } })) >= 3) throw new DomainError("tooMany");
    // The price is read here, never taken from the browser.
    return tx.subPayment.create({
      data: { tenantId: actor.ctx.tenantId, planId, months, method, slipMime, amountCents: plan.priceCents * BigInt(months) },
    });
  });
}

export const slipKey = (tenantId: string, id: string) => `${tenantId}/slip-${id}`;

export async function uploadSlip(actor: Actor, input: z.input<typeof paymentInput>, bytes: Uint8Array): Promise<string> {
  const mime = imageType(bytes);
  if (!mime || bytes.length > MAX_IMAGE_BYTES) throw new DomainError("invalid");
  const payment = await newPayment(actor, input, "slip", mime);
  await storage.put(slipKey(actor.ctx.tenantId, payment.id), bytes);
  return payment.id;
}

export async function startOnlinePayment(actor: Actor, input: z.input<typeof paymentInput>): Promise<string> {
  if (!onlinePaymentAvailable()) throw new DomainError("invalid");
  return (await newPayment(actor, input, "online")).id;
}

/** Marks a payment approved exactly once, and extends the paid period. */
export async function settle(ctx: TenantContext, paymentId: string, approve: boolean, decidedBy: string | null) {
  await db.forContext(ctx, async (tx) => {
    const claimed = await tx.subPayment.updateMany({
      where: { id: paymentId, status: "PENDING" },
      data: { status: approve ? "APPROVED" : "REJECTED", decidedAt: new Date(), decidedBy },
    });
    if (!claimed.count) return;
    const p = await tx.subPayment.findUniqueOrThrow({ where: { id: paymentId } });
    await audit(tx, ctx, approve ? "subscription.paid" : "subscription.rejected", "SubPayment", paymentId, { plan: p.planId, months: p.months });
    if (!approve) return;
    const sub = await tx.subscription.findUnique({ where: { tenantId: ctx.tenantId } });
    const today = colomboDate();
    const current = sub?.paidUntil?.toISOString().slice(0, 10);
    const from = new Date(current && current > today ? current : today);
    from.setUTCMonth(from.getUTCMonth() + p.months);
    await tx.subscription.upsert({
      where: { tenantId: ctx.tenantId },
      create: { tenantId: ctx.tenantId, planId: p.planId, paidUntil: from },
      update: { planId: p.planId, paidUntil: from },
    });
  });
}

/** The test provider's "pay" button. */
export async function completeTestPayment(actor: Actor, paymentId: string) {
  authorize(actor, "salon.manage");
  if (!testPaymentAllowed()) throw new DomainError("forbidden");
  const p = await db.forContext(actor.ctx, (tx) => tx.subPayment.findUnique({ where: { id: z.uuid().parse(paymentId) } }));
  if (p?.method !== "online") throw new DomainError("notFound");
  await settle(actor.ctx, paymentId, true, null);
}

export async function requestSalonDeletion(actor: Actor, typedName: string, wanted: boolean) {
  authorize(actor, "salon.manage");
  await db.forContext(actor.ctx, async (tx) => {
    const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: actor.ctx.tenantId } });
    if (wanted && typedName.trim() !== tenant.name) throw new DomainError("invalid");
    await tx.tenant.update({ where: { id: tenant.id }, data: { deleteRequestedAt: wanted ? new Date() : null } });
    await audit(tx, actor.ctx, wanted ? "salon.delete_requested" : "salon.delete_cancelled", "Tenant", tenant.id);
  });
}

/** Texts owners whose trial or paid period ends within a week, once per end date. */
export async function renewalReminders(today = colomboDate()) {
  for (const s of await system.salons()) {
    if (!s.owner_phone) continue;
    const paid = s.paid_until?.toISOString().slice(0, 10);
    const until = paid ?? s.trial_ends?.toISOString().slice(0, 10) ?? addDays(colomboDate(s.created_at), trialDays());
    if (until < today || until > addDays(today, 7) || s.reminded_for?.toISOString().slice(0, 10) === until) continue;
    const ctx: TenantContext = { userId: "00000000-0000-0000-0000-000000000000", tenantId: s.id, branchIds: "*" };
    const plan = s.plan ?? "starter";
    await db.forContext(ctx, (tx) =>
      tx.subscription.upsert({
        where: { tenantId: s.id },
        create: { tenantId: s.id, planId: plan, remindedFor: new Date(until) },
        update: { remindedFor: new Date(until) },
      }),
    );
    await sms.send(s.owner_phone, `${s.name}: your ${paid ? "plan" : "free trial"} ends on ${until}. Renew: ${process.env.BETTER_AUTH_URL}/more/subscription`).catch(() => {});
  }
}

/** The PayHere form for a plan payment, when the platform has a merchant account. */
export async function platformCheckout(actor: Actor, payment: { id: string; amountCents: bigint; planId: string }, name: string) {
  authorize(actor, "salon.manage");
  const merchant = platformMerchant();
  if (!merchant) return null;
  return checkout(merchant, {
    id: payment.id,
    cents: payment.amountCents,
    item: `Plan: ${payment.planId}`,
    name,
    phone: "0000000000",
    returnUrl: `${process.env.BETTER_AUTH_URL}/more/subscription`,
    notifyUrl: `${process.env.BETTER_AUTH_URL}/api/payhere`,
  });
}

export async function planNotice(form: Record<string, string>): Promise<boolean> {
  const merchant = platformMerchant();
  const id = z.uuid().safeParse(form.order_id);
  const tenantId = id.success ? await system.subPaymentOwner(id.data) : null;
  if (!merchant || !id.success || !tenantId) return false;
  const ctx: TenantContext = { userId: "00000000-0000-0000-0000-000000000000", tenantId, branchIds: "*" };
  const p = await db.forContext(ctx, (tx) => tx.subPayment.findUnique({ where: { id: id.data } }));
  if (p?.method !== "online" || !paidInFull(merchant, form, p.amountCents)) return false;
  await settle(ctx, p.id, true, null);
  return true;
}
