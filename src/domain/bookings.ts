import { z } from "zod";
import type { Tx } from "@/db";
import type { BookingSource, BookingStatus } from "@/generated/prisma/enums";
import { busyIntervals, forStaff, type ServiceRule } from "@/lib/booking-time";
import { customerInput, upsertCustomer } from "./customers";
import { DomainError } from "./errors";
import { authorize, type Actor } from "./permissions";

export const STATUSES = ["BOOKED", "CONFIRMED", "ARRIVED", "IN_SERVICE", "DONE", "NO_SHOW", "CANCELLED"] as const;
const FREES_TIME: BookingStatus[] = ["NO_SHOW", "CANCELLED"];
const addMinutes = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);

export const bookingInput = z.object({
  id: z.uuid(),
  branchId: z.uuid(),
  startsAt: z.iso.datetime({ offset: true }),
  items: z.array(z.object({ serviceId: z.uuid(), staffId: z.uuid() })).min(1).max(20),
  customer: customerInput.optional(),
  note: z.string().trim().max(300).optional(),
  walkIn: z.boolean().default(false),
});

export function isClash(e: unknown): boolean {
  return /23P01|busy_no_overlap|exclusion constraint/i.test(
    `${e instanceof Error ? e.message : ""} ${JSON.stringify((e as { meta?: unknown })?.meta ?? "")} ${String((e as { cause?: unknown })?.cause ?? "")}`,
  );
}

type Planned = ServiceRule & { serviceId: string; staffId: string; name: string };

/** Writes the items and the busy time. The database refuses overlaps. */
async function writeSchedule(tx: Tx, actor: Actor, booking: { id: string; branchId: string }, startsAt: Date, planned: Planned[]) {
  const tenantId = actor.ctx.tenantId;
  const { starts, total } = busyIntervals(planned);
  await tx.bookingItem.createMany({
    data: planned.map((p, i) => ({
      tenantId,
      branchId: booking.branchId,
      bookingId: booking.id,
      serviceId: p.serviceId,
      staffId: p.staffId,
      name: p.name,
      startsAt: addMinutes(startsAt, starts[i]!),
      durationMin: p.durationMin,
      processingMin: p.processingMin,
      finishMin: p.finishMin,
      bufferMin: p.bufferMin,
      priceCents: BigInt(p.priceCents),
      priceFrom: p.priceFrom,
      sortOrder: i,
    })),
  });
  // Busy time is worked out per stylist, over the whole sequence.
  const segments = [...new Set(planned.map((p) => p.staffId))].flatMap((staffId) => {
    const own = planned.map((p) =>
      p.staffId === staffId ? p : { durationMin: 0, finishMin: 0, bufferMin: 0, processingMin: p.durationMin + p.processingMin + p.finishMin + p.bufferMin },
    );
    return busyIntervals(own).intervals.map((s) => ({
      tenantId,
      branchId: booking.branchId,
      bookingId: booking.id,
      staffId,
      startsAt: addMinutes(startsAt, s.from),
      endsAt: addMinutes(startsAt, s.to),
    }));
  });
  try {
    await tx.busySegment.createMany({ data: segments });
  } catch (e) {
    if (isClash(e)) throw new DomainError("clash");
    throw e;
  }
  await tx.booking.update({ where: { id: booking.id }, data: { startsAt, endsAt: addMinutes(startsAt, total) } });
}

async function assertStaffAt(tx: Tx, branchId: string, staffIds: string[]) {
  const unique = [...new Set(staffIds)];
  const found = await tx.staffBranch.count({ where: { branchId, staffId: { in: unique }, staff: { active: true } } });
  if (found !== unique.length) throw new DomainError("invalid");
}

export async function createBooking(
  tx: Tx,
  actor: Actor,
  input: z.input<typeof bookingInput>,
  extra: { source?: BookingSource; tokenHash?: string; customerId?: string } = {},
) {
  authorize(actor, "booking.manage");
  const data = bookingInput.parse(input);
  if (!(await tx.branch.findFirst({ where: { id: data.branchId, active: true } }))) throw new DomainError("notFound");
  await assertStaffAt(tx, data.branchId, data.items.map((i) => i.staffId));

  const services = await tx.service.findMany({ where: { id: { in: data.items.map((i) => i.serviceId) } }, include: { staff: true } });
  const planned = data.items.map((item): Planned => {
    const s = services.find((x) => x.id === item.serviceId);
    if (!s) throw new DomainError("notFound");
    const overrides = s.staff.map((o) => ({ ...o, priceCents: o.priceCents === null ? null : Number(o.priceCents) }));
    const rule = forStaff({ ...s, priceCents: Number(s.priceCents) }, item.staffId, overrides);
    if (!rule) throw new DomainError("invalid");
    return { ...rule, serviceId: s.id, staffId: item.staffId, name: s.nameEn };
  });

  const customerId = data.customer ? await upsertCustomer(tx, actor, data.customer) : (extra.customerId ?? null);
  const startsAt = new Date(data.startsAt);
  await tx.booking.create({
    data: {
      id: data.id,
      tenantId: actor.ctx.tenantId,
      branchId: data.branchId,
      customerId,
      note: data.note,
      status: data.walkIn ? "ARRIVED" : "BOOKED",
      source: extra.source ?? (data.walkIn ? "WALK_IN" : "STAFF"),
      tokenHash: extra.tokenHash,
      startsAt,
      endsAt: startsAt,
    },
  });
  await writeSchedule(tx, actor, data, startsAt, planned);
  return data.id;
}

export const moveInput = z.object({
  id: z.uuid(),
  startsAt: z.iso.datetime({ offset: true }),
  /** Moves every item of `fromStaffId` to this stylist. */
  fromStaffId: z.uuid().optional(),
  staffId: z.uuid().optional(),
});

export async function moveBooking(tx: Tx, actor: Actor, input: z.input<typeof moveInput>) {
  authorize(actor, "booking.manage");
  const { id, startsAt, staffId, fromStaffId } = moveInput.parse(input);
  const booking = await tx.booking.findUnique({ where: { id }, include: { items: { orderBy: { sortOrder: "asc" } } } });
  if (!booking) throw new DomainError("notFound");
  if (booking.status === "DONE" || FREES_TIME.includes(booking.status)) throw new DomainError("invalid");
  const planned: Planned[] = booking.items.map((i) => ({
    ...i,
    id: i.serviceId,
    priceCents: Number(i.priceCents),
    staffId: staffId && (!fromStaffId || i.staffId === fromStaffId) ? staffId : i.staffId,
  }));
  await assertStaffAt(tx, booking.branchId, planned.map((p) => p.staffId));
  await tx.bookingItem.deleteMany({ where: { bookingId: id } });
  await tx.busySegment.deleteMany({ where: { bookingId: id } });
  await writeSchedule(tx, actor, booking, new Date(startsAt), planned);
  await tx.booking.update({ where: { id }, data: { remindedAt: null } });
}

export const statusInput = z.object({ id: z.uuid(), status: z.enum(STATUSES) });

export async function setBookingStatus(tx: Tx, actor: Actor, input: z.input<typeof statusInput>) {
  authorize(actor, "booking.status");
  const { id, status } = statusInput.parse(input);
  const booking = await tx.booking.findUnique({ where: { id }, include: { items: { include: { staff: true } } } });
  if (!booking) throw new DomainError("notFound");
  if (actor.role === "STYLIST") {
    // Stylists move their own customers through the chair, nothing else.
    const own = await tx.staffProfile.findFirst({ where: { membership: { userId: actor.ctx.userId } } });
    const mine = booking.items.some((i) => i.staffId === own?.id);
    if (!mine || !["ARRIVED", "IN_SERVICE", "DONE"].includes(status)) throw new DomainError("forbidden");
  }
  await tx.booking.update({ where: { id }, data: { status } });
  try {
    await tx.busySegment.updateMany({ where: { bookingId: id }, data: { active: !FREES_TIME.includes(status) } });
  } catch (e) {
    if (isClash(e)) throw new DomainError("clash");
    throw e;
  }
}
