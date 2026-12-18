import { describe, expect, it } from "vitest";
import { db, identityDb } from "@/db";
import { applyTemplate } from "@/domain/catalog";
import { decideDeposit, depositNotice, releaseUnpaid, savePaymentSettings } from "@/domain/deposits";
import { runOp } from "@/domain/ops";
import { confirmBooking, managedBooking, publicSlots, requestBookingCode, uploadDepositSlip } from "@/domain/public";
import { report } from "@/domain/reports";
import { parseRange } from "@/lib/range";
import { addDays, colomboDate, weekdayOf } from "@/lib/time";
import { uuidv7 } from "@/lib/uuid";
import { notifySignature } from "@/providers/payhere";
import { newSalon } from "./helpers";

const settings = {
  noShowThreshold: 0, noShowDepositCents: 0, holdHours: 24, bankDetails: "Bank of Test 123",
  payhereMerchantId: "M1", payhereSecret: "s3cret", payhereSandbox: true,
};

async function setup(name: string) {
  const salon = await newSalon(name);
  await applyTemplate(salon, "gents");
  await savePaymentSettings(salon, settings);
  const service = await db.forContext(salon.ctx, async (tx) => {
    const s = await tx.service.findFirstOrThrow({ where: { nameEn: "Gents haircut" } });
    return tx.service.update({ where: { id: s.id }, data: { depositCents: 30_000n } });
  });
  const { slug, branch } = await db.forContext(salon.ctx, async (tx) => ({
    slug: (await tx.tenant.findUniqueOrThrow({ where: { id: salon.ctx.tenantId } })).slug,
    branch: await tx.branch.findFirstOrThrow(),
  }));
  let date = addDays(colomboDate(), 3);
  if (weekdayOf(date) === 0) date = addDays(date, 1);
  async function book() {
    const phone = `07${String(Math.floor(Math.random() * 1e8)).padStart(8, "0").replace(/^./, "1")}`;
    const q = { branchId: branch.id, date, serviceIds: [service.id], staffId: null };
    const start = (await publicSlots(slug, q, "t"))[0]!;
    await requestBookingCode(slug, phone, phone);
    const to = `+94${phone.slice(1)}`;
    const code = /\d{6}/.exec((await identityDb.devMessage.findFirstOrThrow({ where: { recipient: to }, orderBy: { createdAt: "desc" } })).body)![0];
    const token = await confirmBooking(slug, { ...q, start, phone, name: "Dep Test", code, marketing: false });
    return { token, start };
  }
  return { salon, branch, service, book };
}

describe("deposits", () => {
  it("asks for one, accepts a genuine PayHere notice once, and takes it off the bill", async () => {
    const { salon, branch, service, book } = await setup("Deposits");
    const { token } = await book();
    const before = (await managedBooking(token))!;
    expect(before.deposit).toMatchObject({ amountCents: 30_000, status: "REQUESTED" });
    expect(before.deposit!.payhere!.action).toContain("sandbox.payhere.lk");

    const order = before.deposit!.payhere!.fields.order_id!;
    const notice: Record<string, string> = { merchant_id: "M1", order_id: order, payment_id: "P1", payhere_amount: "300.00", payhere_currency: "LKR", status_code: "2" };
    const signed = { ...notice, md5sig: notifySignature({ id: "M1", secret: "s3cret", sandbox: true }, notice) };
    expect(await depositNotice({ ...signed, payhere_amount: "1.00" })).toBe(false);
    expect(await depositNotice({ ...notice, md5sig: "0".repeat(32) })).toBe(false);
    expect(await depositNotice(signed)).toBe(true);
    await depositNotice(signed);
    const after = (await managedBooking(token))!;
    expect([after.status, after.deposit!.status]).toEqual(["CONFIRMED", "PAID"]);

    const booking = await db.forContext(salon.ctx, (tx) => tx.booking.findFirstOrThrow({ where: { branchId: branch.id } }));
    const billId = uuidv7();
    await runOp(salon, {
      opId: uuidv7(), type: "bill.create",
      payload: {
        id: billId, branchId: branch.id, number: "D-A-1", createdAt: new Date().toISOString(), bookingId: booking.id,
        lines: [{ kind: "service", refId: service.id, name: "Gents haircut", staffId: null, qty: 1, unitCents: 80_000 }],
        discount: null, taxes: [], taxInclusive: true, tipCents: 0,
        payments: [{ id: uuidv7(), method: "CASH", amountCents: 50_000 }],
      },
    });
    const bill = await db.forContext(salon.ctx, (tx) => tx.bill.findUniqueOrThrow({ where: { id: billId } }));
    expect([bill.status, bill.paidCents]).toEqual(["PAID", 80_000n]);
    // Money in today is the deposit plus the cash, counted once each.
    expect(await report(salon, parseRange({}))).toMatchObject({ collected: 80_000 });
    await expect(decideDeposit(salon, { id: order, action: "refund" })).rejects.toThrow("invalid");
  });

  it("lets a slip be checked, and releases a time that is never paid for", async () => {
    const { salon, book } = await setup("Slips");
    const paid = await book();
    await uploadDepositSlip(paid.token, "bank", new Uint8Array([0xff, 0xd8, 0xff, 1]));
    const d = await db.forContext(salon.ctx, (tx) => tx.deposit.findFirstOrThrow({ where: { status: "SUBMITTED" } }));
    await decideDeposit(salon, { id: d.id, action: "reject" });
    await decideDeposit(salon, { id: d.id, action: "received" });
    expect((await managedBooking(paid.token))!.status).toBe("CONFIRMED");

    const unpaid = await book();
    await db.forContext(salon.ctx, (tx) => tx.deposit.updateMany({ where: { status: "REQUESTED" }, data: { expiresAt: new Date(Date.now() - 1000) } }));
    await releaseUnpaid();
    expect((await managedBooking(unpaid.token))!.status).toBe("CANCELLED");
    expect((await managedBooking(paid.token))!.status).toBe("CONFIRMED");
  });
});
