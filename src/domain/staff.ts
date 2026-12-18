import { z } from "zod";
import { db, type Tx } from "@/db";
import { allow } from "@/db/throttle";
import { brand } from "@/config/brand";
import { toLkMobile } from "@/lib/phone";
import { email as emailProvider, sms } from "@/providers/messaging";
import { audit } from "./audit";
import { requireRoom } from "./entitlements";
import { DomainError, isUniqueViolation } from "./errors";
import { authorize, type Actor } from "./permissions";
import { assignBranches } from "./schedule";
import { parseWeek, type Shift } from "./branches";

export const staffInput = z.object({
  name: z.string().trim().min(1).max(80),
  contact: z.string().trim().max(120),
  role: z.enum(["MANAGER", "RECEPTIONIST", "STYLIST", "OWNER"]),
  jobTitleId: z.union([z.literal("").transform(() => null), z.uuid()]),
  bookable: z.boolean(),
  branchIds: z.array(z.uuid()).min(1),
});

function parseContact(contact: string) {
  if (!contact) return { phone: null, email: null };
  const phone = toLkMobile(contact);
  if (phone) return { phone, email: null };
  if (z.email().safeParse(contact).success) return { phone: null, email: contact.toLowerCase() };
  throw new DomainError("invalid");
}

/** Who the actor may see and change: owners everyone, managers only their branches. */
function inScope(actor: Actor) {
  return actor.ctx.branchIds === "*" ? {} : { branches: { some: { branchId: { in: actor.ctx.branchIds } } } };
}

async function editable(tx: Tx, actor: Actor, id: string) {
  const staff = await tx.staffProfile.findFirst({ where: { id, ...inScope(actor) }, include: { branches: true } });
  if (!staff) throw new DomainError("notFound");
  // A manager manages the team, not their own peers or the owner.
  if (actor.role !== "OWNER" && (staff.role === "OWNER" || staff.role === "MANAGER")) {
    throw new DomainError("forbidden");
  }
  return staff;
}

export function listStaff(actor: Actor) {
  authorize(actor, "staff.manage");
  return db.forContext(actor.ctx, (tx) =>
    tx.staffProfile.findMany({
      where: inScope(actor),
      include: { jobTitle: true, branches: { include: { days: true } } },
      orderBy: [{ active: "desc" }, { createdAt: "asc" }],
    }),
  );
}

async function syncMembership(tx: Tx, tenantId: string, membershipId: string, role: z.infer<typeof staffInput>["role"], branchIds: string[]) {
  await tx.membership.update({ where: { id: membershipId }, data: { role } });
  await tx.membershipBranch.deleteMany({ where: { membershipId, branchId: { notIn: branchIds } } });
  await tx.membershipBranch.createMany({
    data: branchIds.map((branchId) => ({ tenantId, membershipId, branchId })),
    skipDuplicates: true,
  });
}

export async function saveStaff(actor: Actor, id: string | null, input: z.input<typeof staffInput>) {
  authorize(actor, "staff.manage");
  const { contact, branchIds, ...data } = staffInput.parse(input);
  const { phone, email } = parseContact(contact);
  const tenantId = actor.ctx.tenantId;
  const allowed = actor.ctx.branchIds;
  if (allowed !== "*" && branchIds.some((b) => !allowed.includes(b))) throw new DomainError("forbidden");
  if (actor.role !== "OWNER" && (data.role === "OWNER" || data.role === "MANAGER")) throw new DomainError("forbidden");

  try {
    return await db.forContext(actor.ctx, async (tx) => {
      const before = id ? await editable(tx, actor, id) : null;
      // The owner role is never given or taken away here.
      if ((before?.role === "OWNER") !== (data.role === "OWNER")) throw new DomainError("forbidden");
      if (!before) await requireRoom(tx, tenantId, "staff");
      // Once someone has signed in, their contact belongs to their account.
      const contactData = before?.membershipId ? {} : { phone, email };
      const staffId = before
        ? (await tx.staffProfile.update({ where: { id: before.id }, data: { ...data, ...contactData } })).id
        : (await tx.staffProfile.create({ data: { ...data, ...contactData, tenantId } })).id;
      await assignBranches(tx, tenantId, staffId, branchIds);
      if (before?.membershipId) {
        const all = (await tx.staffBranch.findMany({ where: { staffId } })).map((b) => b.branchId);
        await syncMembership(tx, tenantId, before.membershipId, data.role, all);
      }
      if (!before || before.role !== data.role || before.branches.map((b) => b.branchId).sort().join() !== [...branchIds].sort().join()) {
        await audit(tx, actor.ctx, "staff.permissions_changed", "StaffProfile", staffId, {
          role: data.role,
          previousRole: before?.role ?? null,
          branchIds,
        });
      }
      return staffId;
    });
  } catch (e) {
    if (isUniqueViolation(e)) throw new DomainError("duplicate");
    throw e;
  }
}

/** Lets this person sign in with the phone or email on their profile. */
export async function inviteStaff(actor: Actor, id: string, salonName: string) {
  authorize(actor, "staff.manage");
  const staff = await db.forContext(actor.ctx, async (tx) => {
    const s = await editable(tx, actor, id);
    if (s.membershipId || !s.active || !(s.phone || s.email)) throw new DomainError("invalid");
    return s;
  });
  const to = (staff.phone ?? staff.email) as string;
  if (!(await allow(`invite:${to}`, 3, 3600)) || !(await allow(`invite-tenant:${actor.ctx.tenantId}`, 30, 86400))) {
    throw new DomainError("tooMany");
  }
  await db.forContext(actor.ctx, async (tx) => {
    await tx.staffProfile.update({ where: { id }, data: { invitedAt: new Date() } });
    await audit(tx, actor.ctx, "staff.invited", "StaffProfile", id, { role: staff.role });
  });
  const body = `${salonName} added you on ${brand.name}. Sign in with this ${staff.phone ? "number" : "email"}: ${process.env.BETTER_AUTH_URL}/sign-in`;
  if (staff.phone) await sms.send(staff.phone, body);
  else await emailProvider.send(to, `Join ${salonName}`, body);
}

export async function setStaffActive(actor: Actor, id: string, active: boolean) {
  authorize(actor, "staff.manage");
  await db.forContext(actor.ctx, async (tx) => {
    const staff = await editable(tx, actor, id);
    if (staff.role === "OWNER") throw new DomainError("forbidden");
    if (active && !staff.active) await requireRoom(tx, actor.ctx.tenantId, "staff");
    await tx.staffProfile.update({ where: { id }, data: { active } });
    if (staff.membershipId) await tx.membership.update({ where: { id: staff.membershipId }, data: { active } });
    await audit(tx, actor.ctx, active ? "staff.activated" : "staff.deactivated", "StaffProfile", id);
  });
}

export async function setWorkingDays(actor: Actor, id: string, week: (Shift & { branchId: string })[]) {
  authorize(actor, "staff.manage");
  const days = parseWeek(week).map((d) => ({ ...d, branchId: week.find((w) => w.weekday === d.weekday)!.branchId }));
  await db.forContext(actor.ctx, async (tx) => {
    const staff = await editable(tx, actor, id);
    if (days.some((d) => !staff.branches.some((b) => b.branchId === d.branchId))) throw new DomainError("invalid");
    // Row-level security limits this to shifts in the actor's branches.
    await tx.workingDay.deleteMany({ where: { staffId: id } });
    await tx.workingDay.createMany({
      data: days.map((d) => ({
        tenantId: actor.ctx.tenantId,
        staffId: id,
        branchId: d.branchId,
        weekday: d.weekday,
        startMin: d.from,
        endMin: d.to,
      })),
    });
  });
}

const day = z.iso.date();
export const leaveInput = z
  .object({ fromDate: day, toDate: day, note: z.string().trim().max(120).transform((v) => v || null) })
  .refine((v) => v.toDate >= v.fromDate);

export async function addLeave(actor: Actor, staffId: string, input: z.input<typeof leaveInput>) {
  authorize(actor, "staff.manage");
  const { fromDate, toDate, note } = leaveInput.parse(input);
  await db.forContext(actor.ctx, async (tx) => {
    await editable(tx, actor, staffId);
    await tx.leave.create({
      data: { tenantId: actor.ctx.tenantId, staffId, note, fromDate: new Date(fromDate), toDate: new Date(toDate) },
    });
  });
}

export async function removeLeave(actor: Actor, staffId: string, leaveId: string) {
  authorize(actor, "staff.manage");
  await db.forContext(actor.ctx, async (tx) => {
    await editable(tx, actor, staffId);
    await tx.leave.deleteMany({ where: { id: leaveId, staffId } });
  });
}

export async function addJobTitle(actor: Actor, name: string) {
  authorize(actor, "staff.manage");
  const value = z.string().trim().min(1).max(40).parse(name);
  try {
    await db.forContext(actor.ctx, (tx) => tx.jobTitle.create({ data: { tenantId: actor.ctx.tenantId, name: value } }));
  } catch (e) {
    if (isUniqueViolation(e)) throw new DomainError("duplicate");
    throw e;
  }
}

export async function removeJobTitle(actor: Actor, id: string) {
  authorize(actor, "staff.manage");
  await db.forContext(actor.ctx, async (tx) => {
    await tx.staffProfile.updateMany({ where: { jobTitleId: id }, data: { jobTitleId: null } });
    await tx.jobTitle.deleteMany({ where: { id } });
  });
}
