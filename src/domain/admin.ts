import { z } from "zod";
import { depositSlipKey } from "./deposits";
import { photoKey } from "./profile";
import { db, identityDb, system, type TenantContext } from "@/db";
import { storage } from "@/providers/storage";
import { DomainError } from "./errors";
import { settle, slipKey } from "./subscriptions";

/** Platform staff are named in the environment, never in a salon's data. */
export function isPlatformAdmin(user: { email?: string | null; emailVerified?: boolean }): boolean {
  const list = (process.env.PLATFORM_ADMIN_EMAILS ?? "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
  return Boolean(user.emailVerified && user.email && list.includes(user.email.toLowerCase()));
}

export type Admin = { userId: string };
const scope = (admin: Admin, tenantId: string): TenantContext => ({ userId: admin.userId, tenantId: z.uuid().parse(tenantId), branchIds: "*" });

export async function adminOverview() {
  return {
    salons: await system.salons(),
    payments: await system.pendingPayments(),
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
