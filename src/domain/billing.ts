import { z } from "zod";
import { db, type Tx } from "@/db";
import { allow } from "@/db/throttle";
import { uuidv7 } from "@/lib/uuid";
import { queueFromTemplate } from "./messaging";
import { askForRating } from "./feedback";
import { awardPoints, reverseLoyalty } from "./loyalty";
import { consumeForBill, returnForBill } from "./stock";
import { billStatus, billTotals, REDEMPTIONS } from "@/lib/bill-math";
import { toLkMobile } from "@/lib/phone";
import { colomboDate } from "@/lib/time";
import { audit } from "./audit";
import { customerInput, upsertCustomer } from "./customers";
import { DomainError } from "./errors";
import { formatLkr } from "./money";
import { authorize, type Actor } from "./permissions";

export const METHODS = ["CASH", "CARD", "BANK", "QR"] as const;
const cents = z.number().int().min(0).max(1_000_000_000);
const day = (instant: Date) => new Date(colomboDate(instant));

const payment = z.object({ id: z.uuid(), method: z.enum(METHODS), amountCents: cents.min(1) });

export const billInput = z.object({
  id: z.uuid(),
  branchId: z.uuid(),
  number: z.string().regex(/^[A-Z0-9-]{3,30}$/),
  createdAt: z.iso.datetime({ offset: true }),
  customer: customerInput.optional(),
  bookingId: z.uuid().optional(),
  lines: z
    .array(
      z.object({
        kind: z.enum(["service", "product"]),
        refId: z.uuid(),
        name: z.string().min(1).max(120),
        staffId: z.uuid().nullable(),
        qty: z.number().int().min(1).max(100),
        unitCents: cents,
      }),
    )
    .min(1)
    .max(60),
  discount: z
    .discriminatedUnion("kind", [
      z.object({ kind: z.literal("amount"), cents }),
      z.object({ kind: z.literal("percent"), basisPoints: z.number().int().min(0).max(10_000) }),
    ])
    .nullable(),
  taxes: z.array(z.object({ name: z.string().max(40), basisPoints: z.number().int().min(0).max(10_000) })).max(5),
  taxInclusive: z.boolean(),
  tipCents: cents,
  payments: z.array(payment).max(6),
});

/**
 * Records a bill made at the counter, possibly while offline. It keeps the prices
 * the customer was shown, and is not refused because something changed since:
 * a missing customer, stylist or booking is simply left off.
 */
export async function createBill(tx: Tx, actor: Actor, input: z.input<typeof billInput>) {
  authorize(actor, "bill.create");
  const data = billInput.parse(input);
  const tenantId = actor.ctx.tenantId;
  if (!(await tx.branch.findUnique({ where: { id: data.branchId } }))) throw new DomainError("notFound");

  const totals = billTotals(data.lines, data.discount, data.taxes, data.taxInclusive, data.tipCents);
  const paid = data.payments.reduce((n, p) => n + p.amountCents, 0);
  if (paid > totals.due) throw new DomainError("invalid");

  let customerId: string | null = null;
  if (data.customer && (data.customer.phone || data.customer.name)) customerId = await upsertCustomer(tx, actor, data.customer);
  const booking = data.bookingId ? await tx.booking.findUnique({ where: { id: data.bookingId } }) : null;
  const staff = new Set((await tx.staffProfile.findMany({ select: { id: true } })).map((s) => s.id));
  const clash = await tx.bill.findFirst({ where: { number: data.number } });
  const number = clash ? `${data.number}-${data.id.slice(-4).toUpperCase()}` : data.number;
  const createdAt = new Date(data.createdAt);

  // A deposit already paid for this booking comes off what is owed.
  const deposit = booking
    ? await tx.deposit.findFirst({ where: { bookingId: booking.id, status: "PAID", appliedBillId: null } })
    : null;
  const fromDeposit = deposit ? Math.min(Number(deposit.amountCents), totals.due - paid) : 0;
  const settled = paid + fromDeposit;

  await tx.bill.create({
    data: {
      id: data.id,
      tenantId,
      branchId: data.branchId,
      number,
      customerId,
      bookingId: booking?.id,
      businessDate: day(createdAt),
      createdAt,
      createdBy: actor.ctx.userId,
      status: billStatus(totals.due, settled),
      subtotalCents: totals.subtotal,
      discountCents: totals.discount,
      taxCents: totals.tax,
      taxInclusive: data.taxInclusive,
      tipCents: totals.tip,
      totalCents: totals.total,
      paidCents: settled,
    },
  });
  await tx.billLine.createMany({
    data: data.lines.map((l, i) => ({
      tenantId,
      branchId: data.branchId,
      billId: data.id,
      kind: l.kind,
      refId: l.refId,
      name: l.name,
      staffId: l.staffId && staff.has(l.staffId) ? l.staffId : null,
      qty: l.qty,
      unitCents: l.unitCents,
      totalCents: totals.lineTotals[i]!,
      sortOrder: i,
    })),
  });
  await addPayments(tx, actor, { id: data.id, branchId: data.branchId }, data.payments, createdAt);
  await consumeForBill(tx, tenantId, { id: data.id, branchId: data.branchId, lines: data.lines });
  if (deposit && fromDeposit > 0) {
    await tx.deposit.update({ where: { id: deposit.id }, data: { appliedBillId: data.id } });
    await tx.payment.create({
      data: { id: uuidv7(), tenantId, branchId: data.branchId, billId: data.id, method: "DEPOSIT", amountCents: fromDeposit, businessDate: day(createdAt), createdAt },
    });
  }
  if (booking && !["CANCELLED", "NO_SHOW"].includes(booking.status)) {
    await tx.booking.update({ where: { id: booking.id }, data: { status: "DONE" } });
  }

  // After the deposit, which counts as money paid.
  await awardPoints(tx, tenantId, data.id);
  await askForRating(tx, tenantId, data.id);

  await audit(tx, actor.ctx, "bill.created", "Bill", data.id, { number, total: totals.total, tip: totals.tip }, data.branchId);
  if (totals.discount > 0) {
    await audit(tx, actor.ctx, "bill.discount", "Bill", data.id, { number, discount: totals.discount }, data.branchId);
  }
  // Charging a price other than the catalogue's is worth a trace.
  const services = await tx.service.findMany({ where: { id: { in: data.lines.map((l) => l.refId) } }, include: { staff: true } });
  for (const l of data.lines) {
    const s = services.find((x) => x.id === l.refId);
    const usual = s?.staff.find((o) => o.staffId === l.staffId)?.priceCents ?? s?.priceCents;
    if (usual !== undefined && usual !== BigInt(l.unitCents)) {
      await audit(tx, actor.ctx, "bill.price_changed", "Bill", data.id, { number, item: l.name, usual: String(usual), charged: l.unitCents }, data.branchId);
    }
  }
}

async function addPayments(tx: Tx, actor: Actor, bill: { id: string; branchId: string }, payments: z.infer<typeof payment>[], at: Date) {
  if (!payments.length) return;
  await tx.payment.createMany({
    data: payments.map((p) => ({ ...p, tenantId: actor.ctx.tenantId, branchId: bill.branchId, billId: bill.id, businessDate: day(at), createdAt: at })),
  });
}

export const payInput = z.object({ billId: z.uuid(), createdAt: z.iso.datetime({ offset: true }), payments: z.array(payment).min(1).max(6) });

/** Money collected later against an unpaid or part-paid bill. */
export async function payBill(tx: Tx, actor: Actor, input: z.input<typeof payInput>) {
  authorize(actor, "bill.create");
  const { billId, createdAt, payments } = payInput.parse(input);
  // Lock the bill, so two devices cannot both collect the same balance.
  await tx.$queryRaw`SELECT 1 FROM "Bill" WHERE id = ${billId}::uuid FOR UPDATE`;
  const bill = await tx.bill.findUnique({ where: { id: billId } });
  if (!bill || bill.status === "VOID") throw new DomainError("notFound");
  const due = bill.totalCents + bill.tipCents;
  const paid = bill.paidCents + BigInt(payments.reduce((n, p) => n + p.amountCents, 0));
  if (paid > due) throw new DomainError("invalid");
  await addPayments(tx, actor, bill, payments, new Date(createdAt));
  await tx.bill.update({ where: { id: billId }, data: { paidCents: paid, status: billStatus(Number(due), Number(paid)) } });
  await awardPoints(tx, actor.ctx.tenantId, billId);
  await askForRating(tx, actor.ctx.tenantId, billId);
  await audit(tx, actor.ctx, "bill.payment", "Bill", billId, { number: bill.number, paid: String(paid) }, bill.branchId);
}

const reason = z.string().trim().min(3).max(200);

export async function voidBill(actor: Actor, billId: string, why: string) {
  authorize(actor, "bill.void");
  const text = reason.parse(why);
  await db.forContext(actor.ctx, async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Bill" WHERE id = ${billId}::uuid FOR UPDATE`;
    const bill = await tx.bill.findUnique({ where: { id: billId } });
    if (!bill) throw new DomainError("notFound");
    if (bill.status === "VOID" || bill.refundedCents > 0n) throw new DomainError("invalid");
    await tx.bill.update({ where: { id: billId }, data: { status: "VOID", voidReason: text, voidedAt: new Date() } });
    await returnForBill(tx, billId);
    await reverseLoyalty(tx, billId);
    // The deposit can be used again on the corrected bill.
    await tx.deposit.updateMany({ where: { appliedBillId: billId }, data: { appliedBillId: null } });
    await audit(tx, actor.ctx, "bill.voided", "Bill", billId, { number: bill.number, reason: text, total: String(bill.totalCents) }, bill.branchId);
  });
}

export async function refundBill(actor: Actor, billId: string, input: { amountCents: number; method: (typeof METHODS)[number]; reason: string }) {
  authorize(actor, "bill.void");
  const data = z.object({ amountCents: cents.min(1), method: z.enum(METHODS), reason }).parse(input);
  await db.forContext(actor.ctx, async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Bill" WHERE id = ${billId}::uuid FOR UPDATE`;
    const bill = await tx.bill.findUnique({ where: { id: billId } });
    if (!bill || bill.status === "VOID") throw new DomainError("notFound");
    const refunded = bill.refundedCents + BigInt(data.amountCents);
    // Value from vouchers, points or packages is not handed back as money.
    const redeemed = await tx.payment.aggregate({ _sum: { amountCents: true }, where: { billId, method: { in: [...REDEMPTIONS] } } });
    if (refunded > bill.paidCents - (redeemed._sum.amountCents ?? 0n)) throw new DomainError("invalid");
    await tx.refund.create({
      data: { tenantId: actor.ctx.tenantId, branchId: bill.branchId, billId, ...data, businessDate: day(new Date()), createdBy: actor.ctx.userId },
    });
    await tx.bill.update({ where: { id: billId }, data: { refundedCents: refunded } });
    await audit(tx, actor.ctx, "bill.refunded", "Bill", billId, { number: bill.number, reason: data.reason, amount: data.amountCents }, bill.branchId);
  });
}

/** Cash that should be in the drawer: cash taken on the day minus cash refunded. */
export async function cashTaken(tx: Tx, branchId: string, date: string) {
  const where = { branchId, businessDate: new Date(date), method: "CASH" as const };
  const taken = await tx.payment.aggregate({ _sum: { amountCents: true }, where: { ...where, bill: { status: { not: "VOID" } } } });
  const back = await tx.refund.aggregate({ _sum: { amountCents: true }, where });
  // Advances and deposits handed over in cash are in the drawer too.
  const on = new Date(date);
  const staged = await tx.eventPayment.aggregate({ _sum: { amountCents: true }, where: { branchId, paidDate: on, method: "CASH" } });
  const deposits = await tx.deposit.aggregate({ _sum: { amountCents: true }, where: { branchId, paidDate: on, method: "cash" } });
  // Expenses paid and petty cash topped up from the drawer came out of it.
  const spent = await tx.expense.aggregate({ _sum: { amountCents: true }, where: { branchId, date: on, paidFrom: "drawer" } });
  const moved = await tx.pettyTopUp.aggregate({ _sum: { amountCents: true }, where: { branchId, date: on, fromDrawer: true } });
  const prepaid = await tx.prepaidSale.aggregate({ _sum: { amountCents: true }, where: { branchId, paidDate: on, method: "CASH", voidedAt: null } });
  return (prepaid._sum.amountCents ?? 0n) - (spent._sum.amountCents ?? 0n) - (moved._sum.amountCents ?? 0n) + (taken._sum.amountCents ?? 0n) + (staged._sum.amountCents ?? 0n) + (deposits._sum.amountCents ?? 0n) - (back._sum.amountCents ?? 0n);
}

export const cashUpInput = z.object({ branchId: z.uuid(), date: z.iso.date(), openingCents: cents, countedCents: cents, note: z.string().trim().max(200) });

export async function closeDay(actor: Actor, input: z.input<typeof cashUpInput>) {
  authorize(actor, "bill.create");
  const data = cashUpInput.parse(input);
  return db.forContext(actor.ctx, async (tx) => {
    const expected = BigInt(data.openingCents) + (await cashTaken(tx, data.branchId, data.date));
    const values = {
      openingCents: BigInt(data.openingCents),
      countedCents: BigInt(data.countedCents),
      expectedCents: expected,
      note: data.note || null,
      closedBy: actor.ctx.userId,
      closedAt: new Date(),
    };
    const key = { branchId: data.branchId, businessDate: new Date(data.date) };
    const row = await tx.cashSession.upsert({
      where: { branchId_businessDate: key },
      create: { tenantId: actor.ctx.tenantId, ...key, ...values },
      update: values,
    });
    await audit(tx, actor.ctx, "cash.closed", "CashSession", row.id, { date: data.date, difference: String(values.countedCents - expected) }, data.branchId);
    return { expected, difference: values.countedCents - expected };
  });
}

export const receiptSmsInput = z.object({ billId: z.uuid(), phone: z.string() });

export async function smsReceipt(tx: Tx, actor: Actor, input: z.input<typeof receiptSmsInput>) {
  authorize(actor, "bill.create");
  const { billId, phone } = receiptSmsInput.parse(input);
  const to = toLkMobile(phone);
  const bill = await tx.bill.findUnique({ where: { id: billId }, include: { tenant: true } });
  if (!to || !bill) throw new DomainError("invalid");
  if (!(await allow(`receipt:${billId}`, 3, 3600)) || !(await allow(`receipt-tenant:${actor.ctx.tenantId}`, 500, 86400))) {
    throw new DomainError("tooMany");
  }
  const due = bill.totalCents + bill.tipCents;
  const balance = due - bill.paidCents;
  await queueFromTemplate(tx, actor.ctx.tenantId, "receipt", to, {
    salon: bill.tenant.name,
    bill: bill.number,
    total: formatLkr(due),
    balance: formatLkr(balance),
  });
}
