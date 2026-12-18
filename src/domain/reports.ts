import { isNewMoney } from "@/lib/bill-math";
import { db, type Tx } from "@/db";
import { atMinutes, addDays, colomboDate, weekdayOf, minutesInto } from "@/lib/time";
import type { Range } from "@/lib/range";
import { authorize, type Actor } from "./permissions";

export type Figures = Awaited<ReturnType<typeof figures>>;

const add = <K>(map: Map<K, { count: number; cents: number }>, key: K, count: number, cents: number) => {
  const at = map.get(key) ?? { count: 0, cents: 0 };
  map.set(key, { count: at.count + count, cents: at.cents + cents });
};
const ranked = <K>(map: Map<K, { count: number; cents: number }>) =>
  [...map].map(([key, v]) => ({ key, ...v })).sort((a, b) => b.cents - a.cents || b.count - a.count);

async function figures(tx: Tx, range: Range) {
  const days = { gte: new Date(range.from), lte: new Date(range.to) };
  const instants = { gte: atMinutes(range.from, 0), lt: atMinutes(addDays(range.to, 1), 0) };
  const bills = await tx.bill.findMany({ where: { businessDate: days, status: { not: "VOID" } }, include: { lines: true, customer: true } });
  const voided = await tx.bill.count({ where: { businessDate: days, status: "VOID" } });
  // Money received and returned counts on the day it moved, whenever the bill was made.
  const payments = await tx.payment.findMany({ where: { businessDate: days, bill: { status: { not: "VOID" } } } });
  const refunds = await tx.refund.findMany({ where: { businessDate: days } });
  const taken = await tx.deposit.findMany({ where: { paidDate: days } });
  const returned = await tx.deposit.findMany({ where: { refundedDate: days } });
  const staged = await tx.eventPayment.findMany({ where: { paidDate: days } });
  const bookings = await tx.booking.findMany({ where: { startsAt: instants } });
  const newCustomers = await tx.customer.count({ where: { createdAt: instants } });
  const staff = await tx.staffProfile.findMany({ select: { id: true, name: true } });

  const sum = (list: bigint[]) => list.reduce((n, v) => n + Number(v), 0);
  const methods = new Map<string, { count: number; cents: number }>();
  // Deposit money counts the day it arrives, not again when set against a bill.
  const money = payments.filter((p) => isNewMoney(p.method));
  const prepaid = await tx.prepaidSale.findMany({ where: { paidDate: days, voidedAt: null } });
  for (const p of money) add(methods, p.method, 1, Number(p.amountCents));
  for (const p of prepaid) add(methods, p.method, 1, Number(p.amountCents));
  for (const d of taken) add(methods, "DEPOSIT", 1, Number(d.amountCents));
  for (const p of staged) add(methods, p.method ?? "CASH", 1, Number(p.amountCents));
  const items = new Map<string, { count: number; cents: number }>();
  const byStaff = new Map<string, { count: number; cents: number }>();
  const byDay = new Map<number, { count: number; cents: number }>();
  const byHour = new Map<number, { count: number; cents: number }>();
  const byCustomer = new Map<string, { count: number; cents: number }>();
  for (const b of bills) {
    const date = colomboDate(b.createdAt);
    add(byDay, weekdayOf(date), 1, Number(b.totalCents));
    add(byHour, Math.floor(minutesInto(date, b.createdAt) / 60), 1, Number(b.totalCents));
    if (b.customer) add(byCustomer, b.customer.name || b.customer.phone || "", 1, Number(b.totalCents));
    for (const l of b.lines) {
      add(items, l.name, l.qty, Number(l.totalCents));
      add(byStaff, staff.find((s) => s.id === l.staffId)?.name ?? "—", l.qty, Number(l.totalCents));
    }
  }
  const statuses = new Map<string, { count: number; cents: number }>();
  for (const b of bookings) add(statuses, b.status, 1, 0);

  const collected = sum(money.map((p) => p.amountCents)) + sum(taken.map((d) => d.amountCents)) + sum(staged.map((p) => p.amountCents)) + sum(prepaid.map((p) => p.amountCents));
  const refunded = sum(refunds.map((r) => r.amountCents)) + sum(returned.map((d) => d.amountCents));
  return {
    bills: bills.length,
    voided,
    gross: sum(bills.map((b) => b.totalCents)),
    discounts: sum(bills.map((b) => b.discountCents)),
    tax: sum(bills.map((b) => b.taxCents)),
    tips: sum(bills.map((b) => b.tipCents)),
    collected,
    refunded,
    net: collected - refunded,
    outstanding: bills.reduce((n, b) => n + Number(b.totalCents + b.tipCents - b.paidCents), 0),
    methods: ranked(methods),
    items: ranked(items),
    staff: ranked(byStaff),
    days: [...byDay].map(([key, v]) => ({ key, ...v })).sort((a, b) => a.key - b.key),
    hours: [...byHour].map(([key, v]) => ({ key, ...v })).sort((a, b) => a.key - b.key),
    bookings: ranked(statuses),
    online: bookings.filter((b) => b.source === "ONLINE").length,
    newCustomers,
    topCustomers: ranked(byCustomer).slice(0, 10),
  };
}

export async function report(actor: Actor, range: Range) {
  authorize(actor, "reports.view");
  return db.forContext(actor.ctx, (tx) => figures(tx, range));
}

export async function auditTrail(actor: Actor, page: number) {
  authorize(actor, "audit.view");
  return db.forContext(actor.ctx, async (tx) => {
    const rows = await tx.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 51, skip: page * 50 });
    const people = await tx.staffProfile.findMany({ select: { name: true, membership: { select: { userId: true } } } });
    return {
      more: rows.length > 50,
      rows: rows.slice(0, 50).map((r) => ({ ...r, who: people.find((p) => p.membership?.userId === r.actorUserId)?.name ?? "—" })),
    };
  });
}
