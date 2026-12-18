import { z } from "zod";
import { db, type Tx } from "@/db";
import { toLkMobile } from "@/lib/phone";
import { addDays, atMinutes, colomboDate, fromMinutes } from "@/lib/time";
import { uuidv7 } from "@/lib/uuid";
import { audit } from "./audit";
import { isClash } from "./bookings";
import { upsertCustomer } from "./customers";
import { DomainError } from "./errors";
import { authorize, can, type Actor } from "./permissions";

export const KINDS = ["BRIDE", "GROOM", "HOMECOMING", "ENGAGEMENT", "OTHER"] as const;
const day = z.iso.date();
const money = z.number().int().min(0).max(100_000_000_00);
const uuid = z.uuid();

export type Totals = { lines: number; travel: number; discount: number; total: number; paid: number; balance: number };

export function eventTotals(e: {
  lines: { qty: number; unitCents: bigint }[];
  travelCents: bigint;
  discountCents: bigint;
  payments: { amountCents: bigint; paidDate: Date | null }[];
}): Totals {
  const lines = e.lines.reduce((n, l) => n + l.qty * Number(l.unitCents), 0);
  const travel = Number(e.travelCents);
  const discount = Math.min(Number(e.discountCents), lines + travel);
  const total = lines + travel - discount;
  const paid = e.payments.reduce((n, p) => n + (p.paidDate ? Number(p.amountCents) : 0), 0);
  return { lines, travel, discount, total, paid, balance: total - paid };
}

export const packageInput = z.object({
  kind: z.enum(KINDS),
  name: z.string().trim().min(1).max(80),
  includes: z.string().trim().max(1000),
  priceCents: money,
  durationMin: z.number().int().min(5).max(720),
});

export async function addPackage(actor: Actor, input: z.input<typeof packageInput>) {
  authorize(actor, "catalog.manage");
  const data = packageInput.parse(input);
  await db.forContext(actor.ctx, (tx) => tx.eventPackage.create({ data: { ...data, tenantId: actor.ctx.tenantId } }));
}
export async function hidePackage(actor: Actor, id: string, hidden: boolean) {
  authorize(actor, "catalog.manage");
  await db.forContext(actor.ctx, (tx) => tx.eventPackage.updateMany({ where: { id: uuid.parse(id) }, data: { hidden } }));
}

export const eventInput = z.object({
  branchId: uuid,
  kind: z.enum(KINDS),
  date: day,
  customerName: z.string().trim().min(1).max(80),
  phone: z.string(),
  venue: z.string().trim().max(200),
});

export async function createEvent(actor: Actor, input: z.input<typeof eventInput>, terms: string): Promise<string> {
  authorize(actor, "events.manage");
  const data = eventInput.parse(input);
  if (!toLkMobile(data.phone)) throw new DomainError("invalid");
  return db.forContext(actor.ctx, async (tx) => {
    const branch = await tx.branch.findUnique({ where: { id: data.branchId } });
    if (!branch) throw new DomainError("notFound");
    const customerId = await upsertCustomer(tx, actor, { id: uuidv7(), name: data.customerName, phone: data.phone });
    const event = await tx.event.create({
      data: { tenantId: actor.ctx.tenantId, branchId: data.branchId, customerId, kind: data.kind, date: new Date(data.date), venue: data.venue, terms },
    });
    return event.id;
  });
}

async function editable(tx: Tx, id: string) {
  const event = await tx.event.findUnique({ where: { id: uuid.parse(id) }, include: { lines: true, payments: true } });
  if (!event) throw new DomainError("notFound");
  if (event.status === "CANCELLED" || event.status === "DONE") throw new DomainError("invalid");
  return event;
}

/** Keeps staff time for a confirmed event in step with its lines. */
async function reserve(tx: Tx, tenantId: string, eventId: string) {
  await tx.busySegment.deleteMany({ where: { eventId } });
  const event = await tx.event.findUniqueOrThrow({ where: { id: eventId }, include: { lines: true } });
  if (event.status !== "CONFIRMED") return;
  // One person cannot clash with themselves: merge each stylist's lines first.
  const perStaff = new Map<string, { from: number; to: number }[]>();
  for (const l of event.lines) {
    if (!l.staffId || l.startMin === null) continue;
    const travel = l.atVenue ? event.travelMin : 0;
    const from = atMinutes(l.date.toISOString().slice(0, 10), l.startMin - travel).getTime();
    const to = atMinutes(l.date.toISOString().slice(0, 10), l.startMin + l.durationMin + travel).getTime();
    perStaff.set(l.staffId, [...(perStaff.get(l.staffId) ?? []), { from, to }]);
  }
  const data = [];
  for (const [staffId, spans] of perStaff) {
    const merged: { from: number; to: number }[] = [];
    for (const s of spans.sort((a, b) => a.from - b.from)) {
      const last = merged.at(-1);
      if (last && s.from <= last.to) last.to = Math.max(last.to, s.to);
      else merged.push({ ...s });
    }
    for (const s of merged) data.push({ tenantId, branchId: event.branchId, eventId, staffId, startsAt: new Date(s.from), endsAt: new Date(s.to) });
  }
  if (data.length) await tx.busySegment.createMany({ data });
}

/** A clash with a booking or another event rolls the whole change back. */
async function change(actor: Actor, work: (tx: Tx) => Promise<unknown>) {
  try {
    await db.forContext(actor.ctx, work);
  } catch (e) {
    if (isClash(e)) throw new DomainError("clash");
    throw e;
  }
}

export const detailsInput = z.object({
  date: day,
  venue: z.string().trim().max(200),
  travelCents: money,
  travelMin: z.number().int().min(0).max(300),
  discountCents: money,
  terms: z.string().trim().max(3000),
  notes: z.string().trim().max(2000),
});

export async function saveDetails(actor: Actor, id: string, input: z.input<typeof detailsInput>) {
  authorize(actor, "events.manage");
  const { date, ...data } = detailsInput.parse(input);
  await change(actor, async (tx) => {
    const before = await editable(tx, id);
    if (BigInt(data.discountCents) !== before.discountCents) {
      await audit(tx, actor.ctx, "event.discount", "Event", id, { discount: data.discountCents }, before.branchId);
    }
    await tx.event.update({ where: { id }, data: { ...data, date: new Date(date) } });
    await reserve(tx, actor.ctx.tenantId, id);
  });
}

export const lineInput = z.object({
  person: z.string().trim().min(1).max(80),
  packageId: uuid.nullable(),
  description: z.string().trim().max(200),
  qty: z.number().int().min(1).max(50),
  unitCents: money.nullable(),
  staffId: uuid.nullable(),
  date: day,
  startMin: z.number().int().min(0).max(1439).nullable(),
  durationMin: z.number().int().min(5).max(720).nullable(),
  atVenue: z.boolean(),
});

export async function addLine(actor: Actor, eventId: string, input: z.input<typeof lineInput>) {
  authorize(actor, "events.manage");
  const data = lineInput.parse(input);
  await change(actor, async (tx) => {
    const event = await editable(tx, eventId);
    const pack = data.packageId ? await tx.eventPackage.findUnique({ where: { id: data.packageId } }) : null;
    const description = data.description || pack?.name;
    const unitCents = data.unitCents ?? pack?.priceCents;
    if (!description || unitCents === undefined || unitCents === null) throw new DomainError("invalid");
    await tx.eventLine.create({
      data: {
        tenantId: actor.ctx.tenantId, branchId: event.branchId, eventId, person: data.person, description, qty: data.qty, unitCents,
        staffId: data.staffId, date: new Date(data.date), startMin: data.startMin, durationMin: data.durationMin ?? pack?.durationMin ?? 60, atVenue: data.atVenue,
      },
    });
    await reserve(tx, actor.ctx.tenantId, eventId);
  });
}

export async function removeLine(actor: Actor, eventId: string, lineId: string) {
  authorize(actor, "events.manage");
  await change(actor, async (tx) => {
    await editable(tx, eventId);
    await tx.eventLine.deleteMany({ where: { id: uuid.parse(lineId), eventId } });
    await reserve(tx, actor.ctx.tenantId, eventId);
  });
}

export const stageInput = z.object({ label: z.string().trim().min(1).max(60), dueDate: day, amountCents: money.min(1) });

export async function addPayment(actor: Actor, eventId: string, input: z.input<typeof stageInput>) {
  authorize(actor, "events.manage");
  const data = stageInput.parse(input);
  await change(actor, async (tx) => {
    const event = await editable(tx, eventId);
    await tx.eventPayment.create({
      data: { tenantId: actor.ctx.tenantId, branchId: event.branchId, eventId, label: data.label, dueDate: new Date(data.dueDate), amountCents: data.amountCents },
    });
  });
}

/** Half now, the rest a week before, when no schedule has been written yet. */
export async function suggestSchedule(actor: Actor, eventId: string, labels: { advance: string; balance: string }) {
  authorize(actor, "events.manage");
  await change(actor, async (tx) => {
    const event = await editable(tx, eventId);
    const { total } = eventTotals(event);
    if (event.payments.length || total <= 0) throw new DomainError("invalid");
    const today = colomboDate();
    const week = addDays(event.date.toISOString().slice(0, 10), -7);
    const advance = Math.round(total / 2);
    const base = { tenantId: actor.ctx.tenantId, branchId: event.branchId, eventId };
    await tx.eventPayment.createMany({
      data: [
        { ...base, label: labels.advance, dueDate: new Date(today), amountCents: advance },
        ...(total - advance > 0 ? [{ ...base, label: labels.balance, dueDate: new Date(week > today ? week : today), amountCents: total - advance }] : []),
      ],
    });
  });
}

export async function markPaid(actor: Actor, eventId: string, paymentId: string, method: "CASH" | "CARD" | "BANK" | "QR") {
  authorize(actor, "events.manage");
  const m = z.enum(["CASH", "CARD", "BANK", "QR"]).parse(method);
  await db.forContext(actor.ctx, async (tx) => {
    const done = await tx.eventPayment.updateMany({
      where: { id: uuid.parse(paymentId), eventId: uuid.parse(eventId), paidDate: null },
      data: { paidDate: new Date(colomboDate()), method: m },
    });
    if (!done.count) throw new DomainError("invalid");
    const p = await tx.eventPayment.findUniqueOrThrow({ where: { id: paymentId } });
    await audit(tx, actor.ctx, "event.payment", "Event", eventId, { amount: String(p.amountCents), method: m }, p.branchId);
  });
}

export async function removePayment(actor: Actor, eventId: string, paymentId: string) {
  authorize(actor, "events.manage");
  await db.forContext(actor.ctx, (tx) => tx.eventPayment.deleteMany({ where: { id: uuid.parse(paymentId), eventId: uuid.parse(eventId), paidDate: null } }));
}

export async function setEventStatus(actor: Actor, id: string, status: "QUOTE" | "CONFIRMED" | "DONE" | "CANCELLED") {
  authorize(actor, "events.manage");
  const next = z.enum(["QUOTE", "CONFIRMED", "DONE", "CANCELLED"]).parse(status);
  if (next === "CANCELLED" && !can(actor.role, "bill.void")) throw new DomainError("forbidden");
  await change(actor, async (tx) => {
    const event = await editable(tx, id);
    await tx.event.update({ where: { id }, data: { status: next } });
    await reserve(tx, actor.ctx.tenantId, id);
    await audit(tx, actor.ctx, "event.status", "Event", id, { from: event.status, to: next }, event.branchId);
  });
}

export async function listEvents(actor: Actor) {
  authorize(actor, "events.manage");
  return db.forContext(actor.ctx, async (tx) => {
    const events = await tx.event.findMany({
      where: { date: { gte: new Date(addDays(colomboDate(), -30)) } },
      include: { lines: true, payments: true },
      orderBy: { date: "asc" },
      take: 200,
    });
    const customers = await tx.customer.findMany({ where: { id: { in: events.map((e) => e.customerId) } } });
    return events.map((e) => ({ ...e, customer: customers.find((c) => c.id === e.customerId)?.name ?? "", totals: eventTotals(e) }));
  });
}

export async function getEvent(actor: Actor, id: string) {
  authorize(actor, "events.manage");
  if (!uuid.safeParse(id).success) return null;
  return db.forContext(actor.ctx, async (tx) => {
    const event = await tx.event.findUnique({
      where: { id },
      include: { lines: { orderBy: [{ date: "asc" }, { startMin: "asc" }] }, payments: { orderBy: { dueDate: "asc" } } },
    });
    if (!event) return null;
    return {
      ...event,
      totals: eventTotals(event),
      customer: await tx.customer.findUniqueOrThrow({ where: { id: event.customerId } }),
      branch: await tx.branch.findUniqueOrThrow({ where: { id: event.branchId } }),
      salon: await tx.tenant.findUniqueOrThrow({ where: { id: actor.ctx.tenantId } }),
      staff: await tx.staffProfile.findMany({ where: { active: true, branches: { some: { branchId: event.branchId } } }, orderBy: { name: "asc" } }),
      packages: await tx.eventPackage.findMany({ where: { hidden: false }, orderBy: { name: "asc" } }),
    };
  });
}

/** Calendar notes for confirmed events between two dates. */
export async function eventNotes(tx: Tx, from: string, to: string) {
  const lines = await tx.eventLine.findMany({
    where: { date: { gte: new Date(from), lte: new Date(to) }, event: { status: "CONFIRMED" } },
    include: { event: true },
    orderBy: { startMin: "asc" },
  });
  const staff = await tx.staffProfile.findMany({ select: { id: true, name: true } });
  return lines.map((l) => ({
    date: l.date.toISOString().slice(0, 10),
    branchId: l.branchId,
    closed: false,
    text: [l.startMin === null ? "" : fromMinutes(l.startMin), l.person, l.description, staff.find((s) => s.id === l.staffId)?.name]
      .filter(Boolean)
      .join(" · "),
  }));
}
