import { z } from "zod";
import { db } from "@/db";
import { toMinutes } from "@/lib/time";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { audit } from "./audit";
import { requireRoom } from "./entitlements";
import { DomainError } from "./errors";
import { authorize, type Actor } from "./permissions";
import { addDefaultHours, assignBranches, WEEKDAYS } from "./schedule";

const optional = (max: number) =>
  z.string().trim().max(max).transform((v) => v || null);

/** Business numbers may be landlines. */
export const lkPhone = z.string().trim().transform((v, c) => {
  if (!v) return null;
  const p = parsePhoneNumberFromString(v, "LK");
  if (p?.isValid() && p.country === "LK") return p.number as string;
  c.addIssue({ code: "custom", message: "phone" });
  return z.NEVER;
});

const mapUrl = z.string().trim().max(500).refine((v) => !v || /^https:\/\/\S+$/.test(v)).transform((v) => v || null);

export const branchInput = z.object({
  name: z.string().trim().min(2).max(80),
  city: optional(80),
  address: optional(200),
  phone: lkPhone,
  mapUrl,
});

export const salonInput = z.object({ name: z.string().trim().min(2).max(80), phone: lkPhone });

export async function updateSalon(actor: Actor, input: z.input<typeof salonInput>) {
  authorize(actor, "salon.manage");
  const data = salonInput.parse(input);
  await db.forContext(actor.ctx, (tx) => tx.tenant.update({ where: { id: actor.ctx.tenantId }, data }));
}

export async function createBranch(actor: Actor, input: z.input<typeof branchInput>) {
  authorize(actor, "salon.manage");
  const data = branchInput.parse(input);
  return db.forContext(actor.ctx, async (tx) => {
    const tenantId = actor.ctx.tenantId;
    await requireRoom(tx, tenantId, "branch");
    const branch = await tx.branch.create({ data: { ...data, tenantId } });
    await addDefaultHours(tx, tenantId, branch.id);
    // Owners work everywhere.
    const owners = await tx.staffProfile.findMany({ where: { role: "OWNER" }, include: { branches: true } });
    for (const o of owners) {
      await assignBranches(tx, tenantId, o.id, [...o.branches.map((b) => b.branchId), branch.id]);
    }
    await audit(tx, actor.ctx, "branch.created", "Branch", branch.id, { name: branch.name }, branch.id);
    return branch.id;
  });
}

export async function updateBranch(actor: Actor, id: string, input: z.input<typeof branchInput>) {
  authorize(actor, "branch.manage");
  const data = branchInput.parse(input);
  const { count } = await db.forContext(actor.ctx, (tx) => tx.branch.updateMany({ where: { id }, data }));
  if (!count) throw new DomainError("notFound");
}

export async function setBranchActive(actor: Actor, id: string, active: boolean) {
  authorize(actor, "salon.manage");
  await db.forContext(actor.ctx, async (tx) => {
    if (active) await requireRoom(tx, actor.ctx.tenantId, "branch");
    if (!active && (await tx.branch.count({ where: { active: true, id: { not: id } } })) === 0) {
      throw new DomainError("invalid"); // a salon needs one open branch
    }
    const { count } = await tx.branch.updateMany({ where: { id }, data: { active } });
    if (!count) throw new DomainError("notFound");
    await audit(tx, actor.ctx, active ? "branch.activated" : "branch.deactivated", "Branch", id, undefined, id);
  });
}

export type Shift = { weekday: number; open: string; close: string; enabled: boolean };

/** Validates a week of from/to times; disabled days are left out. */
export function parseWeek(week: Shift[]) {
  return week
    .filter((d) => d.enabled && (WEEKDAYS as readonly number[]).includes(d.weekday))
    .map((d) => {
      const from = toMinutes(d.open);
      const to = toMinutes(d.close);
      if (from === null || to === null || from >= to) throw new DomainError("invalid");
      return { weekday: d.weekday, from, to };
    });
}

export async function setBranchHours(actor: Actor, branchId: string, week: Shift[]) {
  authorize(actor, "branch.manage");
  const days = parseWeek(week);
  await db.forContext(actor.ctx, async (tx) => {
    if (!(await tx.branch.findUnique({ where: { id: branchId } }))) throw new DomainError("notFound");
    await tx.branchHours.deleteMany({ where: { branchId } });
    await tx.branchHours.createMany({
      data: days.map((d) => ({ tenantId: actor.ctx.tenantId, branchId, weekday: d.weekday, openMin: d.from, closeMin: d.to })),
    });
  });
}

