import { z } from "zod";
import { db, type Tx } from "@/db";
import { expiringOnShelf } from "@/lib/stock-math";
import { addDays, colomboDate } from "@/lib/time";
import { audit } from "./audit";
import { DomainError } from "./errors";
import { authorize, type Actor } from "./permissions";

export const EXPIRY_WARNING_DAYS = 30;
const uuid = z.uuid();
const qty = z.number().int().min(-1_000_000).max(1_000_000);

/** Takes stock for what a bill sold and what its services use up. */
export async function consumeForBill(
  tx: Tx,
  tenantId: string,
  bill: { id: string; branchId: string; lines: { kind: string; refId: string; qty: number }[] },
) {
  const usage = await tx.serviceUsage.findMany({ where: { serviceId: { in: bill.lines.filter((l) => l.kind === "service").map((l) => l.refId) } } });
  const products = new Set((await tx.product.findMany({ select: { id: true } })).map((p) => p.id));
  const data = bill.lines.flatMap((l) => {
    const base = { tenantId, branchId: bill.branchId, billId: bill.id };
    if (l.kind === "product") return products.has(l.refId) ? [{ ...base, productId: l.refId, qty: -l.qty, reason: "sale" }] : [];
    return usage.filter((u) => u.serviceId === l.refId).map((u) => ({ ...base, productId: u.productId, qty: -u.qty * l.qty, reason: "use" }));
  });
  if (data.length) await tx.stockMove.createMany({ data });
}

/** A voided bill puts its stock back, as new entries. */
export async function returnForBill(tx: Tx, billId: string) {
  const moves = await tx.stockMove.findMany({ where: { billId, reason: { in: ["sale", "use"] } } });
  if (moves.length) {
    await tx.stockMove.createMany({
      data: moves.map((m) => ({ tenantId: m.tenantId, branchId: m.branchId, productId: m.productId, billId, qty: -m.qty, reason: "adjust" })),
    });
  }
}

export async function stockLevels(tx: Tx, branchId: string) {
  const products = await tx.product.findMany({ where: { hidden: false }, orderBy: { name: "asc" } });
  const sums = await tx.stockMove.groupBy({ by: ["productId"], where: { branchId }, _sum: { qty: true } });
  const dated = await tx.stockMove.findMany({ where: { branchId, reason: "purchase" } });
  const soon = addDays(colomboDate(), EXPIRY_WARNING_DAYS);
  // Only products this branch has ever stocked can be low.
  return products.map((p) => {
    const tracked = sums.some((s) => s.productId === p.id);
    const onHand = sums.find((s) => s.productId === p.id)?._sum.qty ?? 0;
    return {
      ...p,
      onHand,
      low: tracked && onHand <= p.lowAt,
      expiring: expiringOnShelf(
        onHand,
        dated.filter((d) => d.productId === p.id).map((d) => ({ qty: d.qty, expiresOn: d.expiresOn?.toISOString().slice(0, 10) ?? null })),
        soon,
      ),
    };
  });
}

export async function stockPage(actor: Actor, branchId?: string) {
  authorize(actor, "catalog.manage");
  return db.forContext(actor.ctx, async (tx) => {
    const branches = await tx.branch.findMany({ where: { active: true }, orderBy: { createdAt: "asc" } });
    const branch = branches.find((b) => b.id === branchId) ?? branches[0]!;
    return {
      branches,
      branch,
      products: await stockLevels(tx, branch.id),
      suppliers: await tx.supplier.findMany({ orderBy: { name: "asc" } }),
      services: await tx.service.findMany({ where: { hidden: false }, orderBy: { nameEn: "asc" } }),
      usage: await tx.serviceUsage.findMany(),
    };
  });
}

export async function alertCount(tx: Tx, branchIds: string[]) {
  let n = 0;
  for (const id of branchIds) n += (await stockLevels(tx, id)).filter((p) => p.low || p.expiring.length).length;
  return n;
}

export const productInput = z.object({
  name: z.string().trim().min(1).max(80),
  kind: z.enum(["retail", "backbar"]),
  unit: z.string().trim().min(1).max(10),
  priceCents: z.number().int().min(0).max(100_000_000_00),
  lowAt: z.number().int().min(0).max(1_000_000),
  supplierId: uuid.nullable(),
});

export async function saveProduct(actor: Actor, id: string | null, input: z.input<typeof productInput>) {
  authorize(actor, "catalog.manage");
  const data = productInput.parse(input);
  await db.forContext(actor.ctx, async (tx) => {
    if (data.supplierId && !(await tx.supplier.findUnique({ where: { id: data.supplierId } }))) throw new DomainError("notFound");
    if (!id) {
      await tx.product.create({ data: { ...data, tenantId: actor.ctx.tenantId } });
      return;
    }
    const before = await tx.product.findUnique({ where: { id: uuid.parse(id) } });
    if (!before) throw new DomainError("notFound");
    await tx.product.update({ where: { id }, data });
    if (before.priceCents !== BigInt(data.priceCents)) {
      await audit(tx, actor.ctx, "product.price_changed", "Product", id, { from: String(before.priceCents), to: String(data.priceCents) });
    }
  });
}

export const moveInput = z.object({
  branchId: uuid,
  productId: uuid,
  qty: qty.refine((n) => n !== 0),
  reason: z.enum(["purchase", "adjust"]),
  expiresOn: z.iso.date().nullable(),
});

export async function addStock(actor: Actor, input: z.input<typeof moveInput>) {
  authorize(actor, "catalog.manage");
  const data = moveInput.parse(input);
  if (data.reason === "purchase" && data.qty < 0) throw new DomainError("invalid");
  await db.forContext(actor.ctx, async (tx) => {
    if (!(await tx.branch.findUnique({ where: { id: data.branchId } })) || !(await tx.product.findUnique({ where: { id: data.productId } }))) {
      throw new DomainError("notFound");
    }
    await tx.stockMove.create({ data: { ...data, expiresOn: data.expiresOn ? new Date(data.expiresOn) : null, tenantId: actor.ctx.tenantId } });
    if (data.reason === "adjust") await audit(tx, actor.ctx, "stock.adjusted", "Product", data.productId, { qty: data.qty }, data.branchId);
  });
}

export async function addSupplier(actor: Actor, name: string, phone: string) {
  authorize(actor, "catalog.manage");
  const data = z.object({ name: z.string().trim().min(1).max(80), phone: z.string().trim().max(20) }).parse({ name, phone });
  await db.forContext(actor.ctx, (tx) => tx.supplier.create({ data: { ...data, tenantId: actor.ctx.tenantId } }));
}

/** How much of a product one service uses; zero removes it. */
export async function setUsage(actor: Actor, serviceId: string, productId: string, amount: number) {
  authorize(actor, "catalog.manage");
  const n = z.number().int().min(0).max(100_000).parse(amount);
  const key = { serviceId: uuid.parse(serviceId), productId: uuid.parse(productId) };
  await db.forContext(actor.ctx, async (tx) => {
    if (!n) {
      await tx.serviceUsage.deleteMany({ where: key });
      return;
    }
    if (!(await tx.service.findUnique({ where: { id: serviceId } })) || !(await tx.product.findUnique({ where: { id: productId } }))) {
      throw new DomainError("notFound");
    }
    await tx.serviceUsage.upsert({ where: { serviceId_productId: key }, create: { ...key, qty: n, tenantId: actor.ctx.tenantId }, update: { qty: n } });
  });
}
