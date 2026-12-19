import { z } from "zod";
import { db, type TenantContext } from "@/db";
import { allow } from "@/db/throttle";
import { hmac, safeEqual } from "@/lib/crypto";
import { toLkMobile } from "@/lib/phone";
import { colomboDate } from "@/lib/time";
import { DomainError } from "./errors";
import { authorize, type Actor } from "./permissions";

const uuid = z.uuid();

export const queueInput = z.object({
  branchId: uuid,
  kind: z.enum(["queue", "waiting"]),
  date: z.iso.date(),
  name: z.string().trim().min(1).max(60),
  phone: z.string().trim().max(20),
  serviceId: uuid.nullable(),
  staffId: uuid.nullable(),
});

export async function joinQueue(actor: Actor, input: z.input<typeof queueInput>) {
  authorize(actor, "queue.manage");
  const data = queueInput.parse(input);
  const phone = data.phone ? toLkMobile(data.phone) : null;
  if (data.phone && !phone) throw new DomainError("invalid");
  const date = new Date(data.kind === "queue" ? colomboDate() : data.date);
  await db.forContext(actor.ctx, async (tx) => {
    // Locking the branch keeps two devices from issuing the same number.
    const locked = await tx.$queryRaw<unknown[]>`SELECT 1 FROM "Branch" WHERE id = ${data.branchId}::uuid FOR UPDATE`;
    if (!locked.length) throw new DomainError("notFound");
    const last = await tx.queueEntry.aggregate({ _max: { number: true }, where: { branchId: data.branchId, kind: data.kind, date } });
    await tx.queueEntry.create({
      data: { ...data, phone, date, number: (last._max.number ?? 0) + 1, tenantId: actor.ctx.tenantId },
    });
  });
}

export const queueStatus = z.enum(["waiting", "serving", "done", "left"]);

export async function moveInQueue(actor: Actor, id: string, status: z.infer<typeof queueStatus>) {
  authorize(actor, "queue.manage");
  const next = queueStatus.parse(status);
  await db.forContext(actor.ctx, async (tx) => {
    const done = await tx.queueEntry.updateMany({
      where: { id: uuid.parse(id) },
      data: { status: next, ...(next === "serving" ? { calledAt: new Date() } : {}) },
    });
    if (!done.count) throw new DomainError("notFound");
  });
}

export async function queuePage(actor: Actor, branchId?: string) {
  authorize(actor, "queue.manage");
  return db.forContext(actor.ctx, async (tx) => {
    const branches = await tx.branch.findMany({ where: { active: true }, orderBy: { createdAt: "asc" } });
    const branch = branches.find((b) => b.id === branchId) ?? branches[0]!;
    const today = new Date(colomboDate());
    return {
      branches,
      branch,
      tv: tvToken(actor.ctx.tenantId, branch.id),
      queue: await tx.queueEntry.findMany({ where: { branchId: branch.id, kind: "queue", date: today }, orderBy: { number: "asc" } }),
      waiting: await tx.queueEntry.findMany({
        where: { branchId: branch.id, kind: "waiting", date: { gte: today }, status: "waiting" },
        orderBy: [{ date: "asc" }, { number: "asc" }],
      }),
      services: await tx.service.findMany({ where: { hidden: false }, orderBy: { nameEn: "asc" } }),
      staff: await tx.staffProfile.findMany({ where: { active: true, bookable: true, branches: { some: { branchId: branch.id } } }, orderBy: { name: "asc" } }),
    };
  });
}

// ---- TV display -------------------------------------------------------------

/** The screen in the shop needs no sign-in; its address is signed instead. */
export const tvToken = (tenantId: string, branchId: string) => `${tenantId}.${branchId}.${hmac(`tv:${tenantId}:${branchId}`).slice(0, 24)}`;

/** First names and numbers only: this is on a wall for everyone to read. */
export async function tvBoard(token: string) {
  const [tenantId, branchId] = token.split(".");
  if (!uuid.safeParse(tenantId).success || !uuid.safeParse(branchId).success || !safeEqual(token, tvToken(tenantId!, branchId!))) return null;
  if (!(await allow(`tv:${branchId}`, 120, 60))) throw new DomainError("tooMany");
  const ctx: TenantContext = { userId: "00000000-0000-0000-0000-000000000000", tenantId: tenantId!, branchIds: [branchId!] };
  return db.forContext(ctx, async (tx) => {
    const branch = await tx.branch.findUnique({ where: { id: branchId }, include: { tenant: true } });
    if (!branch?.active) return null;
    const page = await tx.salonPage.findUnique({ where: { tenantId }, select: { logoId: true } });
    const list = await tx.queueEntry.findMany({
      where: { branchId, kind: "queue", date: new Date(colomboDate()), status: { in: ["waiting", "serving"] } },
      orderBy: { number: "asc" },
    });
    const show = (e: (typeof list)[number]) => ({ number: e.number, name: e.name.split(/\s+/)[0]! });
    return {
      salon: branch.tenant.name,
      slug: branch.tenant.slug,
      logoId: page?.logoId ?? null,
      branch: branch.name,
      branchId: branch.id,
      serving: list.filter((e) => e.status === "serving").map(show),
      waiting: list.filter((e) => e.status === "waiting").map(show),
    };
  });
}
