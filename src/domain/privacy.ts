import { storage } from "@/providers/storage";
import { photoKey } from "./profile";
import { z } from "zod";
import { db } from "@/db";
import { audit } from "./audit";
import { DomainError } from "./errors";
import { authorize, type Actor } from "./permissions";

/** Everything the salon holds about one person. */
export async function exportCustomer(actor: Actor, customerId: string) {
  authorize(actor, "customers.erase");
  const id = z.uuid().parse(customerId);
  return db.forContext(actor.ctx, async (tx) => {
    const customer = await tx.customer.findUnique({ where: { id } });
    if (!customer) throw new DomainError("notFound");
    await audit(tx, actor.ctx, "customer.exported", "Customer", id);
    return {
      customer,
      bookings: await tx.booking.findMany({ where: { customerId: id }, include: { items: true }, omit: { tokenHash: true } }),
      bills: await tx.bill.findMany({ where: { customerId: id }, include: { lines: true, payments: true } }),
      points: await tx.pointsEntry.findMany({ where: { customerId: id } }),
      packages: await tx.customerPackage.findMany({ where: { customerId: id } }),
      formulas: await tx.colourFormula.findMany({ where: { customerId: id } }),
      photos: await tx.customerPhoto.findMany({ where: { customerId: id } }),
      messages: customer.phone ? await tx.messageLog.findMany({ where: { recipient: customer.phone } }) : [],
    };
  });
}

/**
 * Removes what identifies a person. Bills and bookings stay, without a name or
 * number, because accounts have to be kept.
 */
export async function eraseCustomer(actor: Actor, customerId: string) {
  authorize(actor, "customers.erase");
  const id = z.uuid().parse(customerId);
  const photos = await db.forContext(actor.ctx, async (tx) => {
    const customer = await tx.customer.findUnique({ where: { id } });
    if (!customer) throw new DomainError("notFound");
    if (customer.phone) {
      await tx.queueEntry.updateMany({ where: { phone: customer.phone }, data: { name: "-", phone: null } });
      await tx.messageLog.updateMany({ where: { recipient: customer.phone, status: "QUEUED" }, data: { status: "FAILED", error: "erased" } });
      await tx.messageLog.updateMany({ where: { recipient: customer.phone }, data: { recipient: "erased", body: "" } });
    }
    await tx.event.updateMany({ where: { customerId: id }, data: { venue: "", notes: "" } });
    await tx.booking.updateMany({ where: { customerId: id }, data: { note: null, tokenHash: null } });
    await tx.customer.update({
      where: { id },
      data: { birthday: null, preferences: null, allergies: null, photoConsentAt: null, name: "", phone: null, notes: null, consentAt: null, consentSource: null, erasedAt: new Date() },
    });
    await audit(tx, actor.ctx, "customer.erased", "Customer", id);
    const kept = await tx.customerPhoto.findMany({ where: { customerId: id } });
    await tx.customerPhoto.deleteMany({ where: { customerId: id } });
    const bills = await tx.bill.findMany({ where: { customerId: id }, select: { id: true } });
    await tx.feedback.updateMany({ where: { billId: { in: bills.map((b) => b.id) } }, data: { comment: "" } });
    await tx.colourFormula.deleteMany({ where: { customerId: id } });
    await tx.customer.updateMany({ where: { referredById: id }, data: { referredById: null } });
    return kept;
  });
  await Promise.all(photos.map((p) => storage.remove(photoKey(actor.ctx.tenantId, p.id))));
}

/** The salon's whole data set, for the owner to take with them. */
export async function exportSalon(actor: Actor) {
  authorize(actor, "salon.manage");
  return db.forContext(actor.ctx, async (tx) => {
    await audit(tx, actor.ctx, "salon.exported", "Tenant", actor.ctx.tenantId);
    return {
      salon: await tx.tenant.findUniqueOrThrow({ where: { id: actor.ctx.tenantId } }),
      branches: await tx.branch.findMany({ include: { hours: true } }),
      staff: await tx.staffProfile.findMany({ include: { leaves: true } }),
      workingDays: await tx.workingDay.findMany(),
      categories: await tx.serviceCategory.findMany(),
      services: await tx.service.findMany(),
      products: await tx.product.findMany(),
      customers: await tx.customer.findMany(),
      bookings: await tx.booking.findMany({ include: { items: true }, omit: { tokenHash: true } }),
      bills: await tx.bill.findMany({ include: { lines: true, payments: true, refunds: true } }),
      cashSessions: await tx.cashSession.findMany(),
      deposits: await tx.deposit.findMany(),
      supportTickets: await tx.supportTicket.findMany(),
      feedback: await tx.feedback.findMany(),
      queueEntries: await tx.queueEntry.findMany(),
      pointsEntries: await tx.pointsEntry.findMany(),
      vouchers: await tx.voucher.findMany(),
      packagePlans: await tx.packagePlan.findMany(),
      customerPackages: await tx.customerPackage.findMany(),
      prepaidSales: await tx.prepaidSale.findMany(),
      colourFormulas: await tx.colourFormula.findMany(),
      customerPhotos: await tx.customerPhoto.findMany(),
      suppliers: await tx.supplier.findMany(),
      stockMoves: await tx.stockMove.findMany(),
      serviceUsage: await tx.serviceUsage.findMany(),
      expenses: await tx.expense.findMany(),
      staffPay: await tx.staffPay.findMany(),
      advances: await tx.advance.findMany(),
      salaryRuns: await tx.salaryRun.findMany(),
      commissionRules: await tx.commissionRule.findMany(),
      events: await tx.event.findMany({ include: { lines: true, payments: true } }),
      messages: await tx.messageLog.findMany(),
    };
  });
}

/** JSON with money (BigInt) as strings. */
export const toJson = (value: unknown) => JSON.stringify(value, (_, v) => (typeof v === "bigint" ? v.toString() : v), 2);
