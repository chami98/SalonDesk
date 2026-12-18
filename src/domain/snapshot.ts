import { db } from "@/db";
import type { Snapshot } from "@/offline/types";
import { addDays, atMinutes, colomboDate } from "@/lib/time";
import { can, type Actor } from "./permissions";

/** Everything a device needs to keep the front desk working, scoped to the user. */
export async function snapshot(actor: Actor, range?: { from: string; to: string }): Promise<Snapshot> {
  const today = colomboDate();
  const { from, to } = range ?? { from: addDays(today, -7), to: addDays(today, 14) };
  const seesCustomers = can(actor.role, "customers.view");

  return db.forContext(actor.ctx, async (tx) => {
    const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: actor.ctx.tenantId } });
    const me = await tx.staffProfile.findFirst({ where: { membership: { userId: actor.ctx.userId } } });
    const branches = await tx.branch.findMany({ where: { active: true }, include: { hours: true }, orderBy: { createdAt: "asc" } });
    const staff = await tx.staffProfile.findMany({
      where: { active: true, branches: { some: {} } },
      include: { branches: { include: { days: true } }, leaves: { where: { toDate: { gte: new Date(from) } } } },
      orderBy: { createdAt: "asc" },
    });
    const categories = await tx.serviceCategory.findMany({ orderBy: { sortOrder: "asc" } });
    const services = await tx.service.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] });
    const overrides = await tx.staffService.findMany();
    const bookings = await tx.booking.findMany({
      where: { startsAt: { gte: atMinutes(from, 0), lt: atMinutes(to, 1440) } },
      include: { items: { orderBy: { sortOrder: "asc" } } },
      orderBy: { startsAt: "asc" },
    });
    // A stylist gets only the names on their branches' bookings, never the list or numbers.
    const customers = await tx.customer.findMany({
      where: {
        erasedAt: null,
        ...(seesCustomers ? {} : { id: { in: bookings.flatMap((b) => (b.customerId ? [b.customerId] : [])) } }),
      },
      orderBy: { createdAt: "desc" },
      take: 5000,
    });

    return {
      me: { userId: actor.ctx.userId, role: actor.role, staffId: me?.id ?? null },
      salon: { name: tenant.name, slug: tenant.slug, publicUrl: `${process.env.BETTER_AUTH_URL}/${tenant.slug}` },
      branches: branches.map((b) => ({
        id: b.id, name: b.name, city: b.city, phone: b.phone, address: b.address,
        hours: b.hours.map((h) => ({ weekday: h.weekday, openMin: h.openMin, closeMin: h.closeMin })),
      })),
      staff: staff.map((s) => ({
        id: s.id, name: s.name, bookable: s.bookable,
        branchIds: s.branches.map((b) => b.branchId),
        days: s.branches.flatMap((b) => b.days.map((d) => ({ branchId: d.branchId, weekday: d.weekday, startMin: d.startMin, endMin: d.endMin }))),
        leaves: s.leaves.map((l) => ({ fromDate: l.fromDate.toISOString().slice(0, 10), toDate: l.toDate.toISOString().slice(0, 10) })),
      })),
      categories: categories.map((c) => ({ id: c.id, nameEn: c.nameEn, nameSi: c.nameSi, nameTa: c.nameTa })),
      services: services.map((s) => ({
        id: s.id, categoryId: s.categoryId, nameEn: s.nameEn, nameSi: s.nameSi, nameTa: s.nameTa,
        durationMin: s.durationMin, processingMin: s.processingMin, finishMin: s.finishMin, bufferMin: s.bufferMin,
        priceCents: Number(s.priceCents), priceFrom: s.priceFrom, hidden: s.hidden,
      })),
      overrides: overrides.map((o) => ({
        serviceId: o.serviceId, staffId: o.staffId, offered: o.offered, durationMin: o.durationMin,
        priceCents: o.priceCents === null ? null : Number(o.priceCents),
      })),
      customers: customers.map((c) => ({
        id: c.id, name: c.name,
        phone: seesCustomers ? c.phone : null,
        notes: seesCustomers ? c.notes : null,
        consent: Boolean(c.consentAt) && !c.optedOutAt,
      })),
      bookings: bookings.map((b) => ({
        id: b.id, branchId: b.branchId, customerId: b.customerId, status: b.status, source: b.source,
        startsAt: b.startsAt.toISOString(), endsAt: b.endsAt.toISOString(), note: b.note,
        items: b.items.map((i) => ({
          serviceId: i.serviceId, staffId: i.staffId, name: i.name, startsAt: i.startsAt.toISOString(),
          durationMin: i.durationMin, processingMin: i.processingMin, finishMin: i.finishMin, bufferMin: i.bufferMin,
          priceCents: Number(i.priceCents), priceFrom: i.priceFrom,
        })),
      })),
      range: { from, to },
      generatedAt: new Date().toISOString(),
    };
  });
}
