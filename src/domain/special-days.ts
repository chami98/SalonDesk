import { z } from "zod";
import data from "@/config/holidays-2027.json";
import { db, type Tx } from "@/db";
import { addDays, colomboDate, fromMinutes } from "@/lib/time";
import { DomainError } from "./errors";
import { authorize, type Actor } from "./permissions";

const day = z.iso.date();
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** True when online booking is off for this branch and date. */
export async function closedOn(tx: Tx, branchId: string, date: string): Promise<boolean> {
  const at = new Date(date);
  if (await tx.holiday.findFirst({ where: { date: at, closed: true } })) return true;
  return Boolean(await tx.closure.findFirst({ where: { OR: [{ branchId }, { branchId: null }], fromDate: { lte: at }, toDate: { gte: at } } }));
}

export type DayNote = { date: string; branchId: string | null; text: string; closed: boolean };

/** Holidays, closures and nekath times around today, for the calendar. */
export async function dayNotes(tx: Tx, from: string, to: string): Promise<DayNote[]> {
  const range = { gte: new Date(from), lte: new Date(to) };
  const holidays = await tx.holiday.findMany({ where: { date: range } });
  const closures = await tx.closure.findMany({ where: { fromDate: { lte: range.lte }, toDate: { gte: range.gte } } });
  const times = await tx.auspiciousTime.findMany({ where: { date: range } });
  const notes: DayNote[] = holidays.map((h) => ({ date: iso(h.date), branchId: null, text: h.name, closed: h.closed }));
  for (const c of closures) {
    for (let d = iso(c.fromDate) > from ? iso(c.fromDate) : from; d <= iso(c.toDate) && d <= to; d = addDays(d, 1)) {
      notes.push({ date: d, branchId: c.branchId, text: c.reason, closed: true });
    }
  }
  for (const n of times) notes.push({ date: iso(n.date), branchId: null, text: `${n.label} ${fromMinutes(n.minutes)}`, closed: false });
  return notes;
}

export async function specialDays(actor: Actor) {
  authorize(actor, "branch.manage");
  const since = new Date(addDays(colomboDate(), -1));
  return db.forContext(actor.ctx, async (tx) => ({
    holidays: await tx.holiday.findMany({ where: { date: { gte: since } }, orderBy: { date: "asc" } }),
    closures: await tx.closure.findMany({ where: { toDate: { gte: since } }, orderBy: { fromDate: "asc" } }),
    times: await tx.auspiciousTime.findMany({ where: { date: { gte: since } }, orderBy: [{ date: "asc" }, { minutes: "asc" }] }),
    branches: await tx.branch.findMany({ where: { active: true }, orderBy: { createdAt: "asc" } }),
  }));
}

/** Adds the starting list; dates already there are left as the salon set them. */
export async function importHolidays(actor: Actor): Promise<number> {
  authorize(actor, "salon.manage");
  const tenantId = actor.ctx.tenantId;
  const { count } = await db.forContext(actor.ctx, (tx) =>
    tx.holiday.createMany({ data: data.holidays.map((h) => ({ tenantId, date: new Date(h.date), name: h.name })), skipDuplicates: true }),
  );
  return count;
}

export async function addHoliday(actor: Actor, input: { date: string; name: string; closed: boolean }) {
  authorize(actor, "salon.manage");
  const v = z.object({ date: day, name: z.string().trim().min(1).max(80), closed: z.boolean() }).parse(input);
  await db.forContext(actor.ctx, (tx) =>
    tx.holiday.createMany({ data: [{ tenantId: actor.ctx.tenantId, ...v, date: new Date(v.date) }], skipDuplicates: true }),
  );
}

export async function setHolidayClosed(actor: Actor, id: string, closed: boolean) {
  authorize(actor, "salon.manage");
  await db.forContext(actor.ctx, (tx) => tx.holiday.updateMany({ where: { id: z.uuid().parse(id) }, data: { closed } }));
}

export async function addClosure(actor: Actor, input: { branchId: string | null; from: string; to: string; reason: string }) {
  authorize(actor, "branch.manage");
  const v = z.object({ branchId: z.uuid().nullable(), from: day, to: day, reason: z.string().trim().min(1).max(80) }).parse(input);
  if (v.to < v.from) throw new DomainError("invalid");
  // Only someone who sees every branch can close every branch.
  const allowed = actor.ctx.branchIds;
  if (allowed !== "*" && (!v.branchId || !allowed.includes(v.branchId))) throw new DomainError("forbidden");
  await db.forContext(actor.ctx, (tx) =>
    tx.closure.create({ data: { tenantId: actor.ctx.tenantId, branchId: v.branchId, fromDate: new Date(v.from), toDate: new Date(v.to), reason: v.reason } }),
  );
}

export async function addNekath(actor: Actor, input: { date: string; minutes: number; label: string }) {
  authorize(actor, "salon.manage");
  const v = z.object({ date: day, minutes: z.number().int().min(0).max(1439), label: z.string().trim().min(1).max(60) }).parse(input);
  await db.forContext(actor.ctx, (tx) =>
    tx.auspiciousTime.createMany({ data: [{ tenantId: actor.ctx.tenantId, ...v, date: new Date(v.date) }], skipDuplicates: true }),
  );
}

export async function removeSpecialDay(actor: Actor, kind: "holiday" | "closure" | "nekath", id: string) {
  authorize(actor, kind === "closure" ? "branch.manage" : "salon.manage");
  const where = { id: z.uuid().parse(id) };
  await db.forContext(actor.ctx, async (tx) => {
    if (kind === "holiday") await tx.holiday.deleteMany({ where });
    else if (kind === "nekath") await tx.auspiciousTime.deleteMany({ where });
    else {
      const allowed = actor.ctx.branchIds;
      await tx.closure.deleteMany({ where: { ...where, ...(allowed === "*" ? {} : { branchId: { in: allowed } }) } });
    }
  });
}
