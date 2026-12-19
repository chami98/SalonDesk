import { randomInt } from "node:crypto";
import { z } from "zod";
import { db, type Tx } from "@/db";
import { billStatus, isNewMoney } from "@/lib/bill-math";
import { addDays, colomboDate } from "@/lib/time";
import { uuidv7 } from "@/lib/uuid";
import { audit } from "./audit";
import { DomainError } from "./errors";
import { authorize, type Actor } from "./permissions";

const uuid = z.uuid();
const cents = z.number().int().min(0).max(100_000_000_00);
const SELL_METHODS = ["CASH", "CARD", "BANK", "QR"] as const;
const today = () => new Date(colomboDate());

export async function pointsBalance(tx: Tx, customerId: string) {
  const sum = await tx.pointsEntry.aggregate({ _sum: { points: true }, where: { customerId } });
  return sum._sum.points ?? 0;
}

/** Gives points once, when a bill is fully paid, on the money actually paid. */
export async function awardPoints(tx: Tx, tenantId: string, billId: string) {
  const settings = await tx.loyaltySettings.findUnique({ where: { tenantId } });
  if (!settings) return;
  const bill = await tx.bill.findUnique({ where: { id: billId }, include: { payments: true, customer: true } });
  if (!bill?.customer || bill.status !== "PAID") return;
  if (await tx.pointsEntry.count({ where: { billId, reason: "earn" } })) return;

  const money = bill.payments.filter((p) => isNewMoney(p.method) || p.method === "DEPOSIT").reduce((n, p) => n + Number(p.amountCents), 0);
  const points = Math.floor((money / 10_000) * settings.pointsPer100);
  const customerId = bill.customer.id;
  if (points > 0) await tx.pointsEntry.create({ data: { tenantId, customerId, billId, points, reason: "earn" } });

  // Whoever referred them is thanked after their first paid visit.
  const referrer = bill.customer.referredById;
  if (referrer && settings.referralPoints > 0 && money > 0) {
    const before = await tx.bill.count({ where: { customerId, status: "PAID", id: { not: billId } } });
    if (!before && (await tx.customer.findFirst({ where: { id: referrer, erasedAt: null } }))) {
      await tx.pointsEntry.create({ data: { tenantId, customerId: referrer, billId, points: settings.referralPoints, reason: "referral" } });
    }
  }
}

/** A voided bill takes back the points it gave and returns whatever paid for it. */
export async function reverseLoyalty(tx: Tx, billId: string) {
  const entries = await tx.pointsEntry.findMany({ where: { billId, reason: { not: "reverse" } } });
  if (entries.length) {
    await tx.pointsEntry.createMany({
      data: entries.map((e) => ({ tenantId: e.tenantId, customerId: e.customerId, billId, points: -e.points, reason: "reverse" })),
    });
  }
  const used = await tx.payment.findMany({ where: { billId, method: { in: ["VOUCHER", "PACKAGE"] } } });
  for (const p of used) {
    if (!p.refId) continue;
    if (p.method === "VOUCHER") await tx.voucher.update({ where: { id: p.refId }, data: { balanceCents: { increment: p.amountCents } } });
    else await tx.customerPackage.update({ where: { id: p.refId }, data: { usesLeft: { increment: 1 } } });
  }
}

export const redeemInput = z.discriminatedUnion("type", [
  z.object({ type: z.literal("voucher"), code: z.string().trim().toUpperCase().min(4).max(20) }),
  z.object({ type: z.literal("points"), points: z.number().int().min(1).max(10_000_000) }),
  z.object({ type: z.literal("package"), packageId: uuid }),
]);

/** Pays part of a bill with a voucher, points or a package visit. Online only, so balances cannot be spent twice. */
export async function redeem(actor: Actor, billId: string, input: z.input<typeof redeemInput>) {
  authorize(actor, "bill.create");
  const data = redeemInput.parse(input);
  const tenantId = actor.ctx.tenantId;
  await db.forContext(actor.ctx, async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Bill" WHERE id = ${uuid.parse(billId)}::uuid FOR UPDATE`;
    const bill = await tx.bill.findUnique({ where: { id: billId }, include: { lines: true, payments: true } });
    if (!bill || bill.status === "VOID") throw new DomainError("notFound");
    const due = Number(bill.totalCents + bill.tipCents - bill.paidCents);
    if (due <= 0) throw new DomainError("invalid");

    let amount: number;
    let refId: string | null = null;
    const method = data.type === "voucher" ? "VOUCHER" : data.type === "points" ? "POINTS" : "PACKAGE";

    if (data.type === "voucher") {
      await tx.$queryRaw`SELECT 1 FROM "Voucher" WHERE code = ${data.code} FOR UPDATE`;
      const v = await tx.voucher.findUnique({ where: { tenantId_code: { tenantId, code: data.code } } });
      if (!v || v.voidedAt || v.expiresOn < today() || v.balanceCents <= 0n) throw new DomainError("notFound");
      amount = Math.min(due, Number(v.balanceCents));
      refId = v.id;
      await tx.voucher.update({ where: { id: v.id }, data: { balanceCents: { decrement: BigInt(amount) } } });
    } else if (data.type === "points") {
      const settings = await tx.loyaltySettings.findUnique({ where: { tenantId } });
      if (!bill.customerId || !settings) throw new DomainError("invalid");
      // One at a time per customer, across all their bills.
      await tx.$queryRaw`SELECT 1 FROM "Customer" WHERE id = ${bill.customerId}::uuid FOR UPDATE`;
      const points = Math.min(data.points, Math.ceil(due / settings.pointValueCents));
      if (points > (await pointsBalance(tx, bill.customerId))) throw new DomainError("invalid");
      amount = Math.min(due, points * settings.pointValueCents);
      await tx.pointsEntry.create({ data: { tenantId, customerId: bill.customerId, billId, points: -points, reason: "redeem" } });
    } else {
      await tx.$queryRaw`SELECT 1 FROM "CustomerPackage" WHERE id = ${data.packageId}::uuid FOR UPDATE`;
      const p = await tx.customerPackage.findUnique({ where: { id: data.packageId } });
      if (!p || p.voidedAt || p.kind !== "package" || p.customerId !== bill.customerId || p.usesLeft < 1 || p.expiresOn < today()) {
        throw new DomainError("notFound");
      }
      // One visit covers one unit of that service on the bill.
      const lines = bill.lines.filter((l) => l.refId === p.serviceId);
      const units = lines.reduce((n, l) => n + l.qty, 0);
      const alreadyUsed = bill.payments.filter((x) => x.method === "PACKAGE").length;
      const line = lines[0];
      if (!line || alreadyUsed >= units) throw new DomainError("invalid");
      amount = Math.min(due, Math.round(Number(line.totalCents) / line.qty));
      refId = p.id;
      await tx.customerPackage.update({ where: { id: p.id }, data: { usesLeft: { decrement: 1 } } });
    }

    const paid = bill.paidCents + BigInt(amount);
    await tx.payment.create({
      data: { id: uuidv7(), tenantId, branchId: bill.branchId, billId, method, refId, amountCents: amount, businessDate: today(), createdAt: new Date() },
    });
    await tx.bill.update({ where: { id: billId }, data: { paidCents: paid, status: billStatus(Number(bill.totalCents + bill.tipCents), Number(paid)) } });
    await awardPoints(tx, tenantId, billId);
    await audit(tx, actor.ctx, "bill.redeemed", "Bill", billId, { number: bill.number, with: method, amount }, bill.branchId);
  });
}

/** What is left on a voucher, so the counter can see it before using it. */
export async function voucherBalance(actor: Actor, code: string): Promise<number> {
  authorize(actor, "bill.create");
  const clean = z.string().trim().toUpperCase().min(4).max(20).parse(code);
  return db.forContext(actor.ctx, async (tx) => {
    const v = await tx.voucher.findUnique({ where: { tenantId_code: { tenantId: actor.ctx.tenantId, code: clean } } });
    if (!v || v.voidedAt || v.expiresOn < today() || v.balanceCents <= 0n) throw new DomainError("notFound");
    return Number(v.balanceCents);
  });
}

export async function redeemOptions(actor: Actor, billId: string) {
  authorize(actor, "bill.create");
  if (!uuid.safeParse(billId).success) return null;
  return db.forContext(actor.ctx, async (tx) => {
    const bill = await tx.bill.findUnique({ where: { id: billId }, include: { customer: true } });
    if (!bill || bill.status === "VOID") return null;
    const settings = await tx.loyaltySettings.findUnique({ where: { tenantId: actor.ctx.tenantId } });
    return {
      bill,
      due: bill.totalCents + bill.tipCents - bill.paidCents,
      points: bill.customerId && settings ? await pointsBalance(tx, bill.customerId) : 0,
      pointValueCents: settings?.pointValueCents ?? 0,
      packages: bill.customerId
        ? await tx.customerPackage.findMany({ where: { customerId: bill.customerId, kind: "package", voidedAt: null, usesLeft: { gt: 0 }, expiresOn: { gte: today() } } })
        : [],
    };
  });
}

// ---- Selling ------------------------------------------------------------------

// No 0/O or 1/I, so a code read aloud is not mistyped.
const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const newCode = () => Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

export const voucherInput = z.object({
  branchId: uuid,
  amountCents: cents.min(100),
  method: z.enum(SELL_METHODS),
  forName: z.string().trim().max(80),
  validDays: z.number().int().min(1).max(3650),
});

export async function sellVoucher(actor: Actor, input: z.input<typeof voucherInput>): Promise<string> {
  authorize(actor, "bill.create");
  const data = voucherInput.parse(input);
  const tenantId = actor.ctx.tenantId;
  const code = newCode();
  await db.forContext(actor.ctx, async (tx) => {
    if (!(await tx.branch.findUnique({ where: { id: data.branchId } }))) throw new DomainError("notFound");
    const v = await tx.voucher.create({
      data: { tenantId, code, amountCents: data.amountCents, balanceCents: data.amountCents, forName: data.forName, expiresOn: new Date(addDays(colomboDate(), data.validDays)) },
    });
    await tx.prepaidSale.create({
      data: { tenantId, branchId: data.branchId, kind: "voucher", refId: v.id, label: code, amountCents: data.amountCents, method: data.method, paidDate: today(), createdBy: actor.ctx.userId },
    });
    await audit(tx, actor.ctx, "voucher.sold", "Voucher", v.id, { code, amount: data.amountCents }, data.branchId);
  });
  return code;
}

export async function sellPackage(actor: Actor, input: { branchId: string; customerId: string; planId: string; method: (typeof SELL_METHODS)[number] }) {
  authorize(actor, "bill.create");
  const data = z.object({ branchId: uuid, customerId: uuid, planId: uuid, method: z.enum(SELL_METHODS) }).parse(input);
  const tenantId = actor.ctx.tenantId;
  await db.forContext(actor.ctx, async (tx) => {
    const plan = await tx.packagePlan.findUnique({ where: { id: data.planId } });
    const customer = await tx.customer.findFirst({ where: { id: data.customerId, erasedAt: null } });
    if (!plan || plan.hidden || !customer || !(await tx.branch.findUnique({ where: { id: data.branchId } }))) throw new DomainError("notFound");
    const sold = await tx.customerPackage.create({
      data: {
        tenantId, customerId: data.customerId, name: plan.name, kind: plan.kind, serviceId: plan.serviceId,
        usesLeft: plan.uses, discountBp: plan.discountBp, expiresOn: new Date(addDays(colomboDate(), plan.validDays)),
      },
    });
    await tx.prepaidSale.create({
      data: {
        tenantId, branchId: data.branchId, kind: plan.kind, refId: sold.id, label: plan.name, amountCents: plan.priceCents,
        method: data.method, paidDate: today(), createdBy: actor.ctx.userId,
      },
    });
    await audit(tx, actor.ctx, "package.sold", "CustomerPackage", sold.id, { name: plan.name, price: String(plan.priceCents) }, data.branchId);
  });
}

/** Undoes a mistaken sale, the same day and only if nothing has been used. */
export async function voidSale(actor: Actor, saleId: string) {
  authorize(actor, "bill.void");
  await db.forContext(actor.ctx, async (tx) => {
    const sale = await tx.prepaidSale.findUnique({ where: { id: uuid.parse(saleId) } });
    if (!sale || sale.voidedAt) throw new DomainError("notFound");
    if (sale.paidDate.getTime() !== today().getTime()) throw new DomainError("invalid");
    if (await tx.payment.count({ where: { refId: sale.refId, bill: { status: { not: "VOID" } } } })) throw new DomainError("invalid");
    const voidedAt = new Date();
    if (sale.kind === "voucher") await tx.voucher.update({ where: { id: sale.refId }, data: { voidedAt } });
    else await tx.customerPackage.update({ where: { id: sale.refId }, data: { voidedAt } });
    await tx.prepaidSale.update({ where: { id: sale.id }, data: { voidedAt } });
    await audit(tx, actor.ctx, "sale.voided", "PrepaidSale", sale.id, { label: sale.label, amount: String(sale.amountCents) }, sale.branchId);
  });
}

// ---- Setup --------------------------------------------------------------------

export const settingsInput = z.object({
  pointsPer100: z.number().int().min(0).max(1000),
  pointValueCents: z.number().int().min(1).max(100_000),
  referralPoints: z.number().int().min(0).max(100_000),
});

export async function saveLoyalty(actor: Actor, input: z.input<typeof settingsInput>) {
  authorize(actor, "salon.manage");
  const data = settingsInput.parse(input);
  const tenantId = actor.ctx.tenantId;
  await db.forContext(actor.ctx, async (tx) => {
    await tx.loyaltySettings.upsert({ where: { tenantId }, create: { tenantId, ...data }, update: data });
    await audit(tx, actor.ctx, "loyalty.changed", "Tenant", tenantId, data);
  });
}

export const planInput = z.object({
  name: z.string().trim().min(1).max(80),
  kind: z.enum(["package", "membership"]),
  serviceId: uuid.nullable(),
  uses: z.number().int().min(0).max(1000),
  discountBp: z.number().int().min(0).max(10_000),
  priceCents: cents,
  validDays: z.number().int().min(1).max(3650),
});

export async function addPlan(actor: Actor, input: z.input<typeof planInput>) {
  authorize(actor, "catalog.manage");
  const data = planInput.parse(input);
  const isPackage = data.kind === "package";
  if (isPackage ? !data.serviceId || data.uses < 1 : data.discountBp < 1) throw new DomainError("invalid");
  await db.forContext(actor.ctx, async (tx) => {
    if (isPackage && !(await tx.service.findUnique({ where: { id: data.serviceId! } }))) throw new DomainError("notFound");
    await tx.packagePlan.create({
      data: { ...data, serviceId: isPackage ? data.serviceId : null, uses: isPackage ? data.uses : 0, discountBp: isPackage ? 0 : data.discountBp, tenantId: actor.ctx.tenantId },
    });
  });
}

export async function hidePlan(actor: Actor, planId: string) {
  authorize(actor, "catalog.manage");
  await db.forContext(actor.ctx, (tx) => tx.packagePlan.updateMany({ where: { id: uuid.parse(planId) }, data: { hidden: true } }));
}

export async function loyaltyPage(actor: Actor) {
  authorize(actor, "bill.create");
  return db.forContext(actor.ctx, async (tx) => ({
    settings: await tx.loyaltySettings.findUnique({ where: { tenantId: actor.ctx.tenantId } }),
    plans: await tx.packagePlan.findMany({ where: { hidden: false }, orderBy: { name: "asc" } }),
    services: await tx.service.findMany({ where: { hidden: false }, orderBy: { nameEn: "asc" } }),
    branches: await tx.branch.findMany({ where: { active: true }, orderBy: { createdAt: "asc" } }),
    vouchers: await tx.voucher.findMany({ where: { voidedAt: null }, orderBy: { createdAt: "desc" }, take: 30 }),
    sales: await tx.prepaidSale.findMany({ where: { paidDate: today(), voidedAt: null }, orderBy: { createdAt: "desc" } }),
  }));
}

/** For the customer's own page. */
export async function customerLoyalty(actor: Actor, customerId: string) {
  authorize(actor, "customers.view");
  const id = uuid.parse(customerId);
  return db.forContext(actor.ctx, async (tx) => ({
    points: await pointsBalance(tx, id),
    packages: await tx.customerPackage.findMany({ where: { customerId: id, voidedAt: null, expiresOn: { gte: today() } } }),
    plans: await tx.packagePlan.findMany({ where: { hidden: false }, orderBy: { name: "asc" } }),
    branches: await tx.branch.findMany({ where: { active: true }, orderBy: { createdAt: "asc" } }),
    others: await tx.customer.findMany({
      where: { id: { not: id }, erasedAt: null, phone: { not: null } },
      select: { id: true, name: true, phone: true },
      orderBy: { name: "asc" },
      take: 500,
    }),
  }));
}

export async function setReferrer(actor: Actor, customerId: string, referrerId: string | null) {
  authorize(actor, "customers.view");
  const id = uuid.parse(customerId);
  const by = referrerId ? uuid.parse(referrerId) : null;
  if (by === id) throw new DomainError("invalid");
  await db.forContext(actor.ctx, async (tx) => {
    if (by && !(await tx.customer.findUnique({ where: { id: by } }))) throw new DomainError("notFound");
    await tx.customer.updateMany({ where: { id }, data: { referredById: by } });
  });
}
