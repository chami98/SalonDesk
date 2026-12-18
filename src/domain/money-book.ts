import { z } from "zod";
import { db, type Tx } from "@/db";
import { REDEMPTIONS } from "@/lib/bill-math";
import { commission, payslip, type Slip, type SoldLine } from "@/lib/pay";
import { colomboDate } from "@/lib/time";
import { audit } from "./audit";
import { DomainError, isUniqueViolation } from "./errors";
import { authorize, type Actor } from "./permissions";

export const monthInput = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const day = z.iso.date();
const cents = z.number().int().min(0).max(100_000_000_00);
const uuid = z.uuid();

export function monthRange(month: string) {
  const [y, m] = monthInput.parse(month).split("-").map(Number) as [number, number];
  return { gte: new Date(Date.UTC(y, m - 1, 1)), lte: new Date(Date.UTC(y, m, 0)) };
}

export type SheetLine = Slip & { staffId: string; name: string };

/** Sales by stylist for the month, after each bill's discount is shared across its lines. */
async function soldLines(tx: Tx, month: string): Promise<SoldLine[]> {
  const bills = await tx.bill.findMany({ where: { businessDate: monthRange(month), status: { not: "VOID" } }, include: { lines: true } });
  return bills.flatMap((b) => {
    const keep = b.subtotalCents > 0n ? 1 - Number(b.discountCents) / Number(b.subtotalCents) : 1;
    return b.lines
      .filter((l) => l.staffId)
      .map((l) => ({ staffId: l.staffId!, kind: l.kind as "service" | "product", refId: l.refId, cents: Math.round(Number(l.totalCents) * keep) }));
  });
}

async function computeSheet(tx: Tx, tenantId: string, month: string): Promise<SheetLine[]> {
  const sold = await soldLines(tx, month);
  const rules = await tx.commissionRule.findMany();
  const pay = await tx.staffPay.findMany();
  const rates = (await tx.payrollSettings.findUnique({ where: { tenantId } })) ?? {
    epfEmployeeBp: 800, epfEmployerBp: 1200, etfEmployerBp: 300, epfOnCommission: false,
  };
  const advances = await tx.advance.findMany({ where: { date: monthRange(month) } });
  const staff = await tx.staffProfile.findMany({ orderBy: { name: "asc" } });
  return staff
    .map((s) => {
      const p = pay.find((x) => x.staffId === s.id);
      const slip = payslip(
        {
          basic: Number(p?.basicCents ?? 0n),
          allowance: Number(p?.allowanceCents ?? 0n),
          commission: commission(sold, rules, s.id),
          advances: advances.filter((a) => a.staffId === s.id).reduce((n, a) => n + Number(a.amountCents), 0),
          epf: p?.epf ?? false,
        },
        rates,
      );
      return { staffId: s.id, name: s.name, ...slip };
    })
    .filter((l) => l.gross || l.advances);
}

async function sheetFor(tx: Tx, tenantId: string, month: string) {
  const saved = await tx.salaryRun.findUnique({ where: { tenantId_month: { tenantId, month: monthInput.parse(month) } } });
  if (saved) return { lines: saved.lines as SheetLine[], finalisedAt: saved.finalisedAt };
  return { lines: await computeSheet(tx, tenantId, month), finalisedAt: null };
}

export async function salarySheet(actor: Actor, month: string) {
  authorize(actor, "money.manage");
  return db.forContext(actor.ctx, (tx) => sheetFor(tx, actor.ctx.tenantId, month));
}

/** Freezes the month, so later changes to rates or bills do not rewrite it. */
export async function finaliseSalaries(actor: Actor, month: string) {
  authorize(actor, "money.manage");
  const tenantId = actor.ctx.tenantId;
  try {
    await db.forContext(actor.ctx, async (tx) => {
      const lines = await computeSheet(tx, tenantId, month);
      await tx.salaryRun.create({ data: { tenantId, month: monthInput.parse(month), lines } });
      await audit(tx, actor.ctx, "salary.finalised", "SalaryRun", tenantId, { month, people: lines.length });
    });
  } catch (e) {
    if (isUniqueViolation(e)) throw new DomainError("duplicate");
    throw e;
  }
}

/** A simple view of the month: what came in, what went out. */
export async function profitAndLoss(actor: Actor, month: string) {
  authorize(actor, "money.manage");
  const range = monthRange(month);
  return db.forContext(actor.ctx, async (tx) => {
    const sum = (list: bigint[]) => list.reduce((n, v) => n + Number(v), 0);
    const bills = await tx.bill.findMany({ where: { businessDate: range, status: { not: "VOID" } } });
    const refunds = await tx.refund.findMany({ where: { businessDate: range } });
    const events = await tx.eventPayment.findMany({ where: { paidDate: range } });
    const expenses = await tx.expense.findMany({ where: { date: range } });
    const prepaidSales = await tx.prepaidSale.findMany({ where: { paidDate: range, voidedAt: null } });
    // Already counted as income when the voucher or package was sold.
    const redemptions = await tx.payment.findMany({ where: { businessDate: range, method: { in: [...REDEMPTIONS] }, bill: { status: { not: "VOID" } } } });
    const sheet = await sheetFor(tx, actor.ctx.tenantId, month);

    const sales = sum(bills.map((b) => b.totalCents - b.taxCents));
    const eventIncome = sum(events.map((e) => e.amountCents));
    const refunded = sum(refunds.map((r) => r.amountCents));
    const byCategory = new Map<string, number>();
    for (const e of expenses) byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + Number(e.amountCents));
    const expenseTotal = sum(expenses.map((e) => e.amountCents));
    const salaries = sheet.lines.reduce((n, l) => n + l.gross + l.epfEmployer + l.etfEmployer, 0);
    const prepaid = sum(prepaidSales.map((p) => p.amountCents));
    const redeemed = sum(redemptions.map((p) => p.amountCents));
    const income = sales + eventIncome + prepaid - redeemed - refunded;
    return {
      sales, eventIncome, prepaid, redeemed, refunded, income, salaries, expenseTotal,
      expenses: [...byCategory].sort((a, b) => b[1] - a[1]),
      profit: income - salaries - expenseTotal,
    };
  });
}

// ---- Expenses and petty cash ------------------------------------------------

export const expenseInput = z.object({
  branchId: uuid,
  date: day,
  category: z.string().trim().min(1).max(40),
  amountCents: cents.min(1),
  paidFrom: z.enum(["drawer", "petty", "bank"]),
  note: z.string().trim().max(200),
});

export async function addExpense(actor: Actor, input: z.input<typeof expenseInput>) {
  authorize(actor, "expenses.add");
  const data = expenseInput.parse(input);
  await db.forContext(actor.ctx, async (tx) => {
    if (!(await tx.branch.findUnique({ where: { id: data.branchId } }))) throw new DomainError("notFound");
    const e = await tx.expense.create({ data: { ...data, date: new Date(data.date), tenantId: actor.ctx.tenantId, createdBy: actor.ctx.userId } });
    await audit(tx, actor.ctx, "expense.added", "Expense", e.id, { amount: data.amountCents, category: data.category }, data.branchId);
  });
}

export async function removeExpense(actor: Actor, id: string) {
  authorize(actor, "money.manage");
  await db.forContext(actor.ctx, async (tx) => {
    const e = await tx.expense.findUnique({ where: { id: uuid.parse(id) } });
    if (!e) return;
    await tx.expense.delete({ where: { id: e.id } });
    await audit(tx, actor.ctx, "expense.removed", "Expense", e.id, { amount: String(e.amountCents), category: e.category }, e.branchId);
  });
}

export async function topUpPetty(actor: Actor, input: { branchId: string; amountCents: number; fromDrawer: boolean }) {
  authorize(actor, "expenses.add");
  const data = z.object({ branchId: uuid, amountCents: cents.min(1), fromDrawer: z.boolean() }).parse(input);
  await db.forContext(actor.ctx, async (tx) => {
    if (!(await tx.branch.findUnique({ where: { id: data.branchId } }))) throw new DomainError("notFound");
    await tx.pettyTopUp.create({ data: { ...data, date: new Date(colomboDate()), tenantId: actor.ctx.tenantId } });
  });
}

export async function expenseBook(actor: Actor, month: string) {
  authorize(actor, "expenses.add");
  return db.forContext(actor.ctx, async (tx) => {
    const branches = await tx.branch.findMany({ where: { active: true }, orderBy: { createdAt: "asc" } });
    const ins = await tx.pettyTopUp.groupBy({ by: ["branchId"], _sum: { amountCents: true } });
    const outs = await tx.expense.groupBy({ by: ["branchId"], where: { paidFrom: "petty" }, _sum: { amountCents: true } });
    return {
      branches: branches.map((b) => ({
        ...b,
        petty: (ins.find((x) => x.branchId === b.id)?._sum.amountCents ?? 0n) - (outs.find((x) => x.branchId === b.id)?._sum.amountCents ?? 0n),
      })),
      expenses: await tx.expense.findMany({ where: { date: monthRange(month) }, orderBy: { date: "desc" } }),
    };
  });
}

// ---- Pay rules --------------------------------------------------------------

export const ruleInput = z.object({
  kind: z.enum(["service", "product"]),
  staffId: uuid.nullable(),
  refId: uuid.nullable(),
  fromCents: cents.nullable(),
  basisPoints: z.number().int().min(0).max(10_000),
});

export async function addRule(actor: Actor, input: z.input<typeof ruleInput>) {
  authorize(actor, "money.manage");
  const data = ruleInput.parse(input);
  if (data.fromCents !== null && (data.kind !== "service" || data.refId)) throw new DomainError("invalid");
  await db.forContext(actor.ctx, async (tx) => {
    // A new rule for the same thing replaces the old one.
    await tx.commissionRule.deleteMany({ where: { kind: data.kind, staffId: data.staffId, refId: data.refId, fromCents: data.fromCents } });
    await tx.commissionRule.create({ data: { ...data, tenantId: actor.ctx.tenantId } });
    await audit(tx, actor.ctx, "commission.changed", "CommissionRule", actor.ctx.tenantId, { kind: data.kind, percent: data.basisPoints / 100 });
  });
}

export async function removeRule(actor: Actor, id: string) {
  authorize(actor, "money.manage");
  await db.forContext(actor.ctx, (tx) => tx.commissionRule.deleteMany({ where: { id: uuid.parse(id) } }));
}

export async function savePay(actor: Actor, staffId: string, input: { basicCents: number; allowanceCents: number; epf: boolean }) {
  authorize(actor, "money.manage");
  const data = z.object({ basicCents: cents, allowanceCents: cents, epf: z.boolean() }).parse(input);
  await db.forContext(actor.ctx, async (tx) => {
    const staff = await tx.staffProfile.findUnique({ where: { id: uuid.parse(staffId) } });
    if (!staff) throw new DomainError("notFound");
    await tx.staffPay.upsert({ where: { staffId }, create: { staffId, tenantId: actor.ctx.tenantId, ...data }, update: data });
    await audit(tx, actor.ctx, "salary.changed", "StaffProfile", staffId, { basic: data.basicCents, allowance: data.allowanceCents });
  });
}

export async function addAdvance(actor: Actor, input: { staffId: string; date: string; amountCents: number; note: string }) {
  authorize(actor, "money.manage");
  const data = z.object({ staffId: uuid, date: day, amountCents: cents.min(1), note: z.string().trim().max(100) }).parse(input);
  await db.forContext(actor.ctx, async (tx) => {
    if (!(await tx.staffProfile.findUnique({ where: { id: data.staffId } }))) throw new DomainError("notFound");
    await tx.advance.create({ data: { ...data, date: new Date(data.date), tenantId: actor.ctx.tenantId } });
    await audit(tx, actor.ctx, "salary.advance", "StaffProfile", data.staffId, { amount: data.amountCents });
  });
}

export const ratesInput = z.object({
  epfEmployeeBp: z.number().int().min(0).max(10_000),
  epfEmployerBp: z.number().int().min(0).max(10_000),
  etfEmployerBp: z.number().int().min(0).max(10_000),
  epfOnCommission: z.boolean(),
});

export async function saveRates(actor: Actor, input: z.input<typeof ratesInput>) {
  authorize(actor, "money.manage");
  const data = ratesInput.parse(input);
  const tenantId = actor.ctx.tenantId;
  await db.forContext(actor.ctx, async (tx) => {
    await tx.payrollSettings.upsert({ where: { tenantId }, create: { tenantId, ...data }, update: data });
    await audit(tx, actor.ctx, "salary.rates_changed", "PayrollSettings", tenantId);
  });
}

export async function payRules(actor: Actor) {
  authorize(actor, "money.manage");
  const tenantId = actor.ctx.tenantId;
  return db.forContext(actor.ctx, async (tx) => ({
    rules: await tx.commissionRule.findMany(),
    staff: await tx.staffProfile.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    pay: await tx.staffPay.findMany(),
    services: await tx.service.findMany({ where: { hidden: false }, orderBy: { nameEn: "asc" } }),
    products: await tx.product.findMany({ where: { hidden: false }, orderBy: { name: "asc" } }),
    rates: (await tx.payrollSettings.findUnique({ where: { tenantId } })) ?? { epfEmployeeBp: 800, epfEmployerBp: 1200, etfEmployerBp: 300, epfOnCommission: false },
  }));
}
