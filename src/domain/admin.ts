import { z } from "zod";
import { depositSlipKey } from "./deposits";
import { photoKey } from "./profile";
import { db, identityDb, system, type TenantContext } from "@/db";
import { storage } from "@/providers/storage";
import { addDays, colomboDate } from "@/lib/time";
import { audit } from "./audit";
import { entitlements, planState } from "./entitlements";
import { DomainError } from "./errors";
import { platformUsage } from "./messaging";
import { settle, slipKey } from "./subscriptions";

/** Platform staff are named in the environment, never in a salon's data. */
export function isPlatformAdmin(user: { email?: string | null; emailVerified?: boolean }): boolean {
  const list = (process.env.PLATFORM_ADMIN_EMAILS ?? "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
  return Boolean(user.emailVerified && user.email && list.includes(user.email.toLowerCase()));
}

export type Admin = { userId: string };
const scope = (admin: Admin, tenantId: string): TenantContext => ({ userId: admin.userId, tenantId: z.uuid().parse(tenantId), branchIds: "*" });

/** Plans and trials that end within this many days are worth a phone call. */
const SOON_DAYS = 7;

async function salonList() {
  const today = colomboDate();
  const date = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
  return (await system.salons()).map((s) => {
    const { state, until } = planState({ paidUntil: date(s.paid_until), trialEndsAt: date(s.trial_ends), createdAt: s.created_at }, today);
    return { ...s, state, until, endingSoon: state !== "expired" && until <= addDays(today, SOON_DAYS) };
  });
}
export type AdminSalon = Awaited<ReturnType<typeof salonList>>[number];

export async function adminOverview() {
  return {
    salons: await salonList(),
    payments: await system.pendingPayments(),
    history: await system.recentPayments(),
    tickets: await system.tickets(),
    plans: await identityDb.plan.findMany({ orderBy: { sortOrder: "asc" } }),
  };
}

export async function decidePayment(admin: Admin, tenantId: string, paymentId: string, approve: boolean) {
  await settle(scope(admin, tenantId), z.uuid().parse(paymentId), approve, admin.userId);
}

export async function paymentSlip(admin: Admin, tenantId: string, paymentId: string) {
  const id = z.uuid().parse(paymentId);
  const p = await db.forContext(scope(admin, tenantId), (tx) => tx.subPayment.findUnique({ where: { id } }));
  if (!p?.slipMime) return null;
  const bytes = await storage.get(slipKey(p.tenantId, p.id));
  return bytes ? { bytes, mime: p.slipMime } : null;
}

export const planInput = z.object({
  priceCents: z.number().int().min(0).max(100_000_000),
  maxBranches: z.number().int().min(1).max(1000),
  maxStaff: z.number().int().min(1).max(10_000),
  smsCap: z.number().int().min(0).max(1_000_000),
  features: z.array(z.string()).max(10),
});

export async function savePlan(id: string, input: z.input<typeof planInput>) {
  await identityDb.plan.update({ where: { id }, data: planInput.parse(input) });
}

/** Erases a salon that asked to be deleted: its rows and its files. */
export async function deleteSalon(admin: Admin, tenantId: string) {
  const ctx = scope(admin, tenantId);
  const files = await db.forContext(ctx, async (tx) => {
    const tenant = await tx.tenant.findUnique({ where: { id: ctx.tenantId } });
    if (!tenant?.deleteRequestedAt) throw new DomainError("forbidden");
    const media = await tx.mediaAsset.findMany({ select: { id: true } });
    const slips = await tx.subPayment.findMany({ where: { method: "slip" }, select: { id: true } });
    const photos = await tx.customerPhoto.findMany({ select: { id: true } });
    const deposits = await tx.deposit.findMany({ select: { id: true } });
    await tx.tenant.delete({ where: { id: ctx.tenantId } });
    return [...photos.map((p) => photoKey(ctx.tenantId, p.id)), ...deposits.map((d) => depositSlipKey(ctx.tenantId, d.id)), ...media.map((m) => `${ctx.tenantId}/${m.id}`), ...slips.map((s) => slipKey(ctx.tenantId, s.id))];
  });
  await Promise.all(files.map((f) => storage.remove(f)));
}

/** Counts and settings only. Platform staff are not shown a salon's customers or bills. */
export async function salonDetail(admin: Admin, tenantId: string) {
  if (!z.uuid().safeParse(tenantId).success) return null;
  const salon = (await salonList()).find((s) => s.id === tenantId);
  if (!salon) return null;
  const since = new Date(`${colomboDate().slice(0, 7)}-01`);
  return db.forContext(scope(admin, tenantId), async (tx) => ({
    salon,
    current: await entitlements(tx, tenantId),
    plans: await tx.plan.findMany({ orderBy: { sortOrder: "asc" } }),
    branches: await tx.branch.count({ where: { active: true } }),
    staff: await tx.staffProfile.count({ where: { active: true } }),
    bills: await tx.bill.count({ where: { businessDate: { gte: since }, status: { not: "VOID" } } }),
    bookings: await tx.booking.count({ where: { createdAt: { gte: since } } }),
    sms: (await platformUsage(tx, tenantId)),
  }));
}

export const grantInput = z.object({ planId: z.string().min(1).max(30), paidUntil: z.iso.date(), reason: z.string().trim().min(3).max(200) });

/** For cash payments, goodwill and fixing mistakes. Written to the salon's own audit log. */
export async function grantPlan(admin: Admin, tenantId: string, input: z.input<typeof grantInput>) {
  const data = grantInput.parse(input);
  const ctx = scope(admin, tenantId);
  if (!(await identityDb.plan.findUnique({ where: { id: data.planId } }))) throw new DomainError("notFound");
  await db.forContext(ctx, async (tx) => {
    const values = { planId: data.planId, paidUntil: new Date(data.paidUntil) };
    await tx.subscription.upsert({ where: { tenantId: ctx.tenantId }, create: { tenantId: ctx.tenantId, ...values }, update: values });
    await audit(tx, ctx, "subscription.granted", "Tenant", ctx.tenantId, data);
  });
}

export async function answerTicket(admin: Admin, tenantId: string, ticketId: string, reply: string, close: boolean) {
  const text = z.string().trim().max(2000).parse(reply);
  await db.forContext(scope(admin, tenantId), async (tx) => {
    const done = await tx.supportTicket.updateMany({
      where: { id: z.uuid().parse(ticketId) },
      data: { ...(text ? { reply: text, repliedAt: new Date() } : {}), ...(close ? { closedAt: new Date() } : {}) },
    });
    if (!done.count) throw new DomainError("notFound");
  });
}
