import { z } from "zod";
import { db, type Tx } from "@/db";
import { serviceTemplates, type TemplateKey } from "@/config/service-templates";
import { audit } from "./audit";
import { DomainError } from "./errors";
import { parseRupees } from "./money";
import { authorize, type Actor } from "./permissions";

const name = z.string().trim().min(1).max(80);
const optionalName = z.string().trim().max(80).transform((v) => v || null);
const rupees = z.string().transform((v, c) => {
  const cents = parseRupees(v);
  if (cents !== null) return cents;
  c.addIssue({ code: "custom", message: "money" });
  return z.NEVER;
});
const minutes = (min: number, max: number) => z.coerce.number().int().min(min).max(max);

export const categoryInput = z.object({ nameEn: name, nameSi: optionalName, nameTa: optionalName });

export const serviceInput = categoryInput.extend({
  categoryId: z.uuid(),
  durationMin: minutes(5, 720),
  processingMin: minutes(0, 720),
  finishMin: minutes(0, 720),
  bufferMin: minutes(0, 240),
  price: rupees,
  priceFrom: z.boolean(),
  deposit: rupees.optional(),
});

async function nextOrder(tx: Tx, model: "serviceCategory" | "service", categoryId?: string) {
  const last =
    model === "service"
      ? await tx.service.findFirst({ where: { categoryId }, orderBy: { sortOrder: "desc" } })
      : await tx.serviceCategory.findFirst({ orderBy: { sortOrder: "desc" } });
  return (last?.sortOrder ?? 0) + 1;
}

export async function createCategory(actor: Actor, input: z.input<typeof categoryInput>) {
  authorize(actor, "catalog.manage");
  const data = categoryInput.parse(input);
  return db.forContext(actor.ctx, async (tx) => {
    const sortOrder = await nextOrder(tx, "serviceCategory");
    return (await tx.serviceCategory.create({ data: { ...data, sortOrder, tenantId: actor.ctx.tenantId } })).id;
  });
}

/** Creates (no id) or updates a service. Price changes are audited. */
export async function saveService(actor: Actor, id: string | null, input: z.input<typeof serviceInput>) {
  authorize(actor, "catalog.manage");
  const { price, deposit, ...rest } = serviceInput.parse(input);
  const data = { ...rest, priceCents: price, depositCents: deposit };
  return db.forContext(actor.ctx, async (tx) => {
    if (!(await tx.serviceCategory.findUnique({ where: { id: data.categoryId } }))) throw new DomainError("notFound");
    if (!id) {
      const sortOrder = await nextOrder(tx, "service", data.categoryId);
      const created = await tx.service.create({ data: { ...data, sortOrder, tenantId: actor.ctx.tenantId } });
      await audit(tx, actor.ctx, "service.created", "Service", created.id, { priceCents: String(price) });
      return created.id;
    }
    const before = await tx.service.findUnique({ where: { id } });
    if (!before) throw new DomainError("notFound");
    await tx.service.update({ where: { id }, data });
    if (before.priceCents !== price || before.priceFrom !== data.priceFrom) {
      await audit(tx, actor.ctx, "service.price_changed", "Service", id, {
        from: String(before.priceCents),
        to: String(price),
        priceFrom: data.priceFrom,
      });
    }
    return id;
  });
}

export async function setServiceHidden(actor: Actor, id: string, hidden: boolean) {
  authorize(actor, "catalog.manage");
  await db.forContext(actor.ctx, (tx) => tx.service.updateMany({ where: { id }, data: { hidden } }));
}

export async function moveService(actor: Actor, id: string, direction: "up" | "down") {
  authorize(actor, "catalog.manage");
  await db.forContext(actor.ctx, async (tx) => {
    const service = await tx.service.findUnique({ where: { id } });
    if (!service) throw new DomainError("notFound");
    const list = await tx.service.findMany({
      where: { categoryId: service.categoryId },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    });
    const at = list.findIndex((s) => s.id === id);
    const to = direction === "up" ? at - 1 : at + 1;
    if (to < 0 || to >= list.length) return;
    [list[at], list[to]] = [list[to]!, list[at]!];
    for (const [i, s] of list.entries()) {
      await tx.service.update({ where: { id: s.id }, data: { sortOrder: i + 1 } });
    }
  });
}

export const overrideInput = z.object({
  offered: z.boolean(),
  price: z.union([z.literal("").transform(() => null), rupees]),
  durationMin: z.union([z.literal("").transform(() => null), minutes(5, 720)]),
});

/** Per-stylist price, duration and whether they do this service at all. */
export async function setStaffService(actor: Actor, serviceId: string, staffId: string, input: z.input<typeof overrideInput>) {
  authorize(actor, "catalog.manage");
  const { offered, price, durationMin } = overrideInput.parse(input);
  await db.forContext(actor.ctx, async (tx) => {
    const before = await tx.staffService.findUnique({ where: { staffId_serviceId: { staffId, serviceId } } });
    if (offered && price === null && durationMin === null) {
      await tx.staffService.deleteMany({ where: { staffId, serviceId } });
    } else {
      const data = { offered, priceCents: price, durationMin };
      await tx.staffService.upsert({
        where: { staffId_serviceId: { staffId, serviceId } },
        create: { ...data, tenantId: actor.ctx.tenantId, staffId, serviceId },
        update: data,
      });
    }
    if ((before?.priceCents ?? null) !== price) {
      await audit(tx, actor.ctx, "service.staff_price_changed", "Service", serviceId, {
        staffId,
        from: before?.priceCents == null ? null : String(before.priceCents),
        to: price === null ? null : String(price),
      });
    }
  });
}

/** Adds a ready-made list. Anything with the same English name is left alone. */
export async function applyTemplate(actor: Actor, key: TemplateKey) {
  authorize(actor, "catalog.manage");
  const template = serviceTemplates[key];
  if (!template) throw new DomainError("invalid");
  const tenantId = actor.ctx.tenantId;
  return db.forContext(actor.ctx, async (tx) => {
    // Serialises double taps, which would otherwise add everything twice.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${tenantId}, 1))`;
    let added = 0;
    for (const c of template.categories) {
      const category =
        (await tx.serviceCategory.findFirst({ where: { nameEn: c.en } })) ??
        (await tx.serviceCategory.create({
          data: { tenantId, nameEn: c.en, nameSi: c.si, nameTa: c.ta, sortOrder: await nextOrder(tx, "serviceCategory") },
        }));
      for (const s of c.services) {
        if (await tx.service.findFirst({ where: { nameEn: s.en } })) continue;
        await tx.service.create({
          data: {
            tenantId,
            categoryId: category.id,
            nameEn: s.en,
            nameSi: s.si,
            nameTa: s.ta,
            durationMin: s.minutes,
            processingMin: s.processing ?? 0,
            finishMin: s.finish ?? 0,
            priceCents: BigInt(s.rupees) * 100n,
            priceFrom: s.from ?? false,
            sortOrder: await nextOrder(tx, "service", category.id),
          },
        });
        added++;
      }
    }
    await audit(tx, actor.ctx, "service.template_applied", "Tenant", tenantId, { template: key, added });
    return added;
  });
}

/** The name in the viewer's language, falling back to English. */
export function localName(row: { nameEn: string; nameSi: string | null; nameTa: string | null }, locale: string) {
  return (locale === "si" ? row.nameSi : locale === "ta" ? row.nameTa : null) || row.nameEn;
}
