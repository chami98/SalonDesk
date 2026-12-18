import { z } from "zod";
import { db, system, type TenantContext, type Tx } from "@/db";
import { allow } from "@/db/throttle";
import { decrypt, encrypt } from "@/lib/crypto";
import { colomboDate, timeLabel } from "@/lib/time";
import { checkout, paidInFull, type Checkout, type Merchant } from "@/providers/payhere";
import { storage } from "@/providers/storage";
import { audit } from "./audit";
import { setBookingStatus } from "./bookings";
import { DomainError } from "./errors";
import { imageType, MAX_IMAGE_BYTES } from "./media";
import { queueFromTemplate } from "./messaging";
import { authorize, type Actor } from "./permissions";

const NOBODY = "00000000-0000-0000-0000-000000000000";
const context = (tenantId: string): TenantContext => ({ userId: NOBODY, tenantId, branchIds: "*" });
const today = () => new Date(colomboDate());
export const depositSlipKey = (tenantId: string, id: string) => `${tenantId}/deposit-${id}`;

/** Called while an online booking is made: does it need money first? */
export async function requestDepositIfNeeded(
  tx: Tx,
  tenantId: string,
  booking: { id: string; branchId: string; customerId: string; serviceIds: string[]; startsAt: Date },
): Promise<bigint> {
  const settings = await tx.paymentSettings.findUnique({ where: { tenantId } });
  // Without a way to pay, asking would only lose the booking.
  if (!settings || !(settings.bankDetails || settings.qrImageId || settings.payhereSecret)) return 0n;
  const services = await tx.service.findMany({ where: { id: { in: booking.serviceIds } } });
  let amount = services.reduce((n, s) => n + s.depositCents, 0n);
  if (settings.noShowThreshold > 0) {
    const missed = await tx.booking.count({ where: { customerId: booking.customerId, status: "NO_SHOW" } });
    if (missed >= settings.noShowThreshold && settings.noShowDepositCents > amount) amount = settings.noShowDepositCents;
  }
  if (amount <= 0n) return 0n;
  // The hold ends after holdHours, and in any case when the appointment starts.
  const held = settings.holdHours ? new Date(Math.min(Date.now() + settings.holdHours * 3_600_000, booking.startsAt.getTime())) : null;
  await tx.deposit.create({ data: { tenantId, branchId: booking.branchId, bookingId: booking.id, amountCents: amount, expiresAt: held } });
  return amount;
}

async function merchantOf(tx: Tx, tenantId: string): Promise<Merchant | null> {
  const s = await tx.paymentSettings.findUnique({ where: { tenantId } });
  return s?.payhereMerchantId && s.payhereSecret
    ? { id: s.payhereMerchantId, secret: decrypt(s.payhereSecret), sandbox: s.payhereSandbox }
    : null;
}

export type PublicDeposit = {
  amountCents: number;
  status: string;
  bankDetails: string | null;
  qrImageId: string | null;
  payhere: Checkout | null;
  expiresAt: string | null;
};

/** For the customer's own booking page; the caller has already checked the link. */
export async function depositFor(tx: Tx, tenantId: string, bookingId: string, returnUrl: string): Promise<PublicDeposit | null> {
  const d = await tx.deposit.findUnique({ where: { tenantId_bookingId: { tenantId, bookingId } } });
  if (!d) return null;
  const settings = await tx.paymentSettings.findUnique({ where: { tenantId } });
  const booking = await tx.booking.findUniqueOrThrow({ where: { id: bookingId }, include: { customer: true, tenant: true } });
  const open = ["REQUESTED", "REJECTED"].includes(d.status) && booking.status !== "CANCELLED";
  const merchant = open ? await merchantOf(tx, tenantId) : null;
  return {
    amountCents: Number(d.amountCents),
    status: d.status,
    bankDetails: open ? (settings?.bankDetails ?? null) : null,
    qrImageId: open ? (settings?.qrImageId ?? null) : null,
    payhere: merchant
      ? checkout(merchant, {
          id: d.id,
          cents: d.amountCents,
          item: `${booking.tenant.name} deposit`,
          name: booking.customer?.name ?? "",
          phone: booking.customer?.phone ?? "",
          returnUrl,
          notifyUrl: `${process.env.BETTER_AUTH_URL}/api/payhere`,
        })
      : null,
    expiresAt: d.expiresAt?.toISOString() ?? null,
  };
}

/** A customer's photo of a transfer or LankaQR payment, sent from their booking link. */
export async function submitSlip(tenantId: string, bookingId: string, method: "bank" | "qr", bytes: Uint8Array) {
  const mime = imageType(bytes);
  if (!mime || bytes.length > MAX_IMAGE_BYTES) throw new DomainError("invalid");
  if (!(await allow(`deposit-slip:${bookingId}`, 5, 3600))) throw new DomainError("tooMany");
  await db.forContext(context(tenantId), async (tx) => {
    const d = await tx.deposit.findUnique({ where: { tenantId_bookingId: { tenantId, bookingId } } });
    if (!d || !["REQUESTED", "REJECTED"].includes(d.status)) throw new DomainError("invalid");
    await storage.put(depositSlipKey(tenantId, d.id), bytes);
    await tx.deposit.update({ where: { id: d.id }, data: { status: "SUBMITTED", method, slipMime: mime } });
  });
}

/** Marks a deposit received, confirms the booking and tells the customer. Runs once. */
async function settle(tx: Tx, actor: Actor, id: string, method: string, gatewayRef?: string) {
  const claimed = await tx.deposit.updateMany({
    where: { id, status: { in: ["REQUESTED", "SUBMITTED", "REJECTED"] } },
    data: { status: "PAID", method, gatewayRef, paidDate: today(), expiresAt: null },
  });
  if (!claimed.count) return;
  const d = await tx.deposit.findUniqueOrThrow({ where: { id } });
  const booking = await tx.booking.findUniqueOrThrow({ where: { id: d.bookingId }, include: { customer: true, tenant: true } });
  if (booking.status === "BOOKED") await tx.booking.update({ where: { id: booking.id }, data: { status: "CONFIRMED" } });
  await audit(tx, actor.ctx, "deposit.received", "Deposit", id, { amount: String(d.amountCents), method }, d.branchId);
  if (booking.customer?.phone) {
    await queueFromTemplate(tx, actor.ctx.tenantId, "deposit_received", booking.customer.phone, {
      salon: booking.tenant.name,
      total: `Rs ${d.amountCents / 100n}`,
      date: colomboDate(booking.startsAt),
      time: timeLabel(booking.startsAt),
    });
  }
}

export const decisionInput = z.object({ id: z.uuid(), action: z.enum(["received", "reject", "refund"]) });

export async function decideDeposit(actor: Actor, input: z.input<typeof decisionInput>) {
  const { id, action } = decisionInput.parse(input);
  authorize(actor, action === "refund" ? "bill.void" : "booking.manage");
  await db.forContext(actor.ctx, async (tx) => {
    const d = await tx.deposit.findUnique({ where: { id } });
    if (!d) throw new DomainError("notFound");
    if (action === "received") return settle(tx, actor, id, d.method ?? "cash");
    if (action === "reject") {
      await tx.deposit.updateMany({ where: { id, status: "SUBMITTED" }, data: { status: "REJECTED" } });
      return audit(tx, actor.ctx, "deposit.rejected", "Deposit", id, undefined, d.branchId);
    }
    const done = await tx.deposit.updateMany({ where: { id, status: "PAID", appliedBillId: null }, data: { status: "REFUNDED", refundedDate: today() } });
    if (!done.count) throw new DomainError("invalid");
    await audit(tx, actor.ctx, "deposit.refunded", "Deposit", id, { amount: String(d.amountCents) }, d.branchId);
  });
}

export async function listDeposits(actor: Actor) {
  authorize(actor, "booking.manage");
  return db.forContext(actor.ctx, async (tx) => {
    const rows = await tx.deposit.findMany({
      where: { OR: [{ status: { in: ["REQUESTED", "SUBMITTED", "REJECTED"] } }, { status: "PAID", appliedBillId: null }] },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    const bookings = await tx.booking.findMany({ where: { id: { in: rows.map((r) => r.bookingId) } }, include: { customer: true } });
    return rows.map((d) => {
      const b = bookings.find((x) => x.id === d.bookingId)!;
      return { ...d, startsAt: b.startsAt, bookingStatus: b.status, customer: b.customer?.name || b.customer?.phone || "" };
    });
  });
}

export async function depositSlip(actor: Actor, id: string) {
  authorize(actor, "booking.manage");
  const d = await db.forContext(actor.ctx, (tx) => tx.deposit.findUnique({ where: { id: z.uuid().parse(id) } }));
  if (!d?.slipMime) return null;
  const bytes = await storage.get(depositSlipKey(d.tenantId, d.id));
  return bytes ? { bytes, mime: d.slipMime } : null;
}

/** PayHere's server-to-server notice. The signature is the only proof. */
export async function depositNotice(form: Record<string, string>): Promise<boolean> {
  const id = z.uuid().safeParse(form.order_id);
  const tenantId = id.success ? await system.depositOwner(id.data) : null;
  if (!id.success || !tenantId) return false;
  const actor: Actor = { ctx: context(tenantId), role: "OWNER" };
  return db.forContext(actor.ctx, async (tx) => {
    const merchant = await merchantOf(tx, tenantId);
    const d = await tx.deposit.findUnique({ where: { id: id.data } });
    if (!merchant || !d || !paidInFull(merchant, form, d.amountCents)) return false;
    await settle(tx, actor, d.id, "payhere", String(form.payment_id ?? "").slice(0, 60));
    return true;
  });
}

/** Frees the time of bookings whose deposit never came. */
export async function releaseUnpaid() {
  for (const { tenant_id, deposit_id } of await system.expiredDeposits()) {
    const actor: Actor = { ctx: context(tenant_id), role: "OWNER" };
    await db.forContext(actor.ctx, async (tx) => {
      const d = await tx.deposit.findUniqueOrThrow({ where: { id: deposit_id } });
      await setBookingStatus(tx, actor, { id: d.bookingId, status: "CANCELLED" });
      await audit(tx, actor.ctx, "deposit.expired", "Deposit", d.id, undefined, d.branchId);
    });
  }
}

export const settingsInput = z.object({
  noShowThreshold: z.number().int().min(0).max(20),
  noShowDepositCents: z.number().int().min(0).max(100_000_00),
  holdHours: z.number().int().min(0).max(168),
  bankDetails: z.string().trim().max(400),
  payhereMerchantId: z.string().trim().max(40),
  /** Empty keeps the stored secret. */
  payhereSecret: z.string().trim().max(200),
  payhereSandbox: z.boolean(),
});

export async function savePaymentSettings(actor: Actor, input: z.input<typeof settingsInput>, qrImageId?: string) {
  authorize(actor, "salon.manage");
  const v = settingsInput.parse(input);
  const tenantId = actor.ctx.tenantId;
  const data = {
    noShowThreshold: v.noShowThreshold,
    noShowDepositCents: v.noShowDepositCents,
    holdHours: v.holdHours,
    bankDetails: v.bankDetails || null,
    payhereMerchantId: v.payhereMerchantId || null,
    payhereSandbox: v.payhereSandbox,
    ...(v.payhereSecret ? { payhereSecret: encrypt(v.payhereSecret) } : v.payhereMerchantId ? {} : { payhereSecret: null }),
    ...(qrImageId ? { qrImageId } : {}),
  };
  await db.forContext(actor.ctx, async (tx) => {
    await tx.paymentSettings.upsert({ where: { tenantId }, create: { tenantId, ...data }, update: data });
    await audit(tx, actor.ctx, "payments.settings_changed", "PaymentSettings", tenantId);
  });
}

export async function paymentSettings(actor: Actor) {
  authorize(actor, "salon.manage");
  const s = await db.forContext(actor.ctx, (tx) => tx.paymentSettings.findUnique({ where: { tenantId: actor.ctx.tenantId } }));
  // The secret never leaves the server.
  return s ? { ...s, payhereSecret: null, hasSecret: Boolean(s.payhereSecret) } : null;
}

