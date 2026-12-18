import { z } from "zod";
import { db } from "@/db";
import { storage } from "@/providers/storage";
import { colomboDate } from "@/lib/time";
import { uuidv7 } from "@/lib/uuid";
import { audit } from "./audit";
import { DomainError } from "./errors";
import { imageType, MAX_IMAGE_BYTES } from "./media";
import { authorize, type Actor } from "./permissions";

const uuid = z.uuid();
export const MAX_PHOTOS = 40;
export const photoKey = (tenantId: string, id: string) => `${tenantId}/photo-${id}`;

export async function customerProfile(actor: Actor, customerId: string) {
  authorize(actor, "customers.view");
  const id = uuid.safeParse(customerId);
  if (!id.success) return null;
  return db.forContext(actor.ctx, async (tx) => {
    const customer = await tx.customer.findUnique({
      where: { id: id.data },
      include: { formulas: { orderBy: [{ date: "desc" }, { id: "desc" }] }, photos: { orderBy: { takenAt: "desc" } } },
    });
    if (!customer || customer.erasedAt) return null;
    return {
      customer,
      bills: await tx.bill.findMany({ where: { customerId: id.data, status: { not: "VOID" } }, include: { lines: true }, orderBy: { createdAt: "desc" }, take: 50 }),
      upcoming: await tx.booking.findMany({
        where: { customerId: id.data, startsAt: { gte: new Date() }, status: { in: ["BOOKED", "CONFIRMED"] } },
        include: { items: true },
        orderBy: { startsAt: "asc" },
      }),
    };
  });
}

export const profileInput = z.object({
  preferences: z.string().trim().max(1000),
  allergies: z.string().trim().max(500),
  photoConsent: z.boolean(),
  birthday: z.string().regex(/^(|(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01]))$/).default(""),
});

export async function saveProfile(actor: Actor, customerId: string, input: z.input<typeof profileInput>) {
  authorize(actor, "customers.view");
  const data = profileInput.parse(input);
  const id = uuid.parse(customerId);
  const removed = await db.forContext(actor.ctx, async (tx) => {
    const customer = await tx.customer.findUnique({ where: { id }, include: { photos: true } });
    if (!customer || customer.erasedAt) throw new DomainError("notFound");
    const consentAt = data.photoConsent ? (customer.photoConsentAt ?? new Date()) : null;
    await tx.customer.update({
      where: { id },
      data: { birthday: data.birthday || null, preferences: data.preferences || null, allergies: data.allergies || null, photoConsentAt: consentAt },
    });
    if (Boolean(customer.photoConsentAt) !== data.photoConsent) {
      await audit(tx, actor.ctx, data.photoConsent ? "photo.consent_given" : "photo.consent_withdrawn", "Customer", id);
    }
    // Withdrawing consent deletes what was kept under it.
    if (data.photoConsent) return [];
    await tx.customerPhoto.deleteMany({ where: { customerId: id } });
    return customer.photos;
  });
  await Promise.all(removed.map((p) => storage.remove(photoKey(actor.ctx.tenantId, p.id))));
}

export async function addFormula(actor: Actor, customerId: string, formula: string) {
  authorize(actor, "customers.view");
  const data = z.object({ customerId: uuid, formula: z.string().trim().min(1).max(500) }).parse({ customerId, formula });
  await db.forContext(actor.ctx, async (tx) => {
    if (!(await tx.customer.findUnique({ where: { id: data.customerId } }))) throw new DomainError("notFound");
    await tx.colourFormula.create({
      data: { ...data, date: new Date(colomboDate()), tenantId: actor.ctx.tenantId, createdBy: actor.ctx.userId },
    });
  });
}

export async function addPhoto(actor: Actor, customerId: string, kind: "before" | "after", bytes: Uint8Array) {
  authorize(actor, "customers.view");
  const data = z.object({ customerId: uuid, kind: z.enum(["before", "after"]) }).parse({ customerId, kind });
  const mime = imageType(bytes);
  if (!mime || bytes.length > MAX_IMAGE_BYTES) throw new DomainError("invalid");
  const id = uuidv7();
  await db.forContext(actor.ctx, async (tx) => {
    const customer = await tx.customer.findUnique({ where: { id: data.customerId } });
    if (!customer) throw new DomainError("notFound");
    if (!customer.photoConsentAt) throw new DomainError("forbidden");
    if ((await tx.customerPhoto.count({ where: { customerId: data.customerId } })) >= MAX_PHOTOS) throw new DomainError("tooMany");
    await tx.customerPhoto.create({ data: { ...data, id, mime, tenantId: actor.ctx.tenantId } });
  });
  await storage.put(photoKey(actor.ctx.tenantId, id), bytes);
  return id;
}

export async function removePhoto(actor: Actor, photoId: string) {
  authorize(actor, "customers.view");
  const id = uuid.parse(photoId);
  await db.forContext(actor.ctx, (tx) => tx.customerPhoto.deleteMany({ where: { id } }));
  await storage.remove(photoKey(actor.ctx.tenantId, id));
}

export async function photo(actor: Actor, photoId: string) {
  authorize(actor, "customers.view");
  const id = uuid.parse(photoId);
  const row = await db.forContext(actor.ctx, (tx) => tx.customerPhoto.findUnique({ where: { id } }));
  const bytes = row && (await storage.get(photoKey(actor.ctx.tenantId, id)));
  return bytes ? { bytes, mime: row.mime } : null;
}
