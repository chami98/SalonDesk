import { describe, expect, it } from "vitest";
import { db } from "@/db";
import { cashTaken, refundBill, voidBill } from "@/domain/billing";
import { applyTemplate } from "@/domain/catalog";
import { addPlan, customerLoyalty, loyaltyPage, redeem, saveLoyalty, sellPackage, sellVoucher, setReferrer } from "@/domain/loyalty";
import { runOp } from "@/domain/ops";
import { colomboDate } from "@/lib/time";
import { uuidv7 } from "@/lib/uuid";
import { newSalon } from "./helpers";

describe("loyalty", () => {
  it("sells, redeems, earns and gives everything back on void", async () => {
    const salon = await newSalon("Points");
    await applyTemplate(salon, "gents");
    const { branch, service } = await db.forContext(salon.ctx, async (tx) => ({
      branch: await tx.branch.findFirstOrThrow(),
      service: await tx.service.findFirstOrThrow({ where: { nameEn: "Gents haircut" } }),
    }));
    const [friend, guest] = [uuidv7(), uuidv7()];
    await db.forContext(salon.ctx, (tx) =>
      tx.customer.createMany({ data: [{ id: friend, tenantId: salon.ctx.tenantId, name: "Friend" }, { id: guest, tenantId: salon.ctx.tenantId, name: "Guest", phone: "+94771112233" }] }),
    );
    await saveLoyalty(salon, { pointsPer100: 1, pointValueCents: 100, referralPoints: 50 });
    await setReferrer(salon, guest, friend);
    await addPlan(salon, { name: "3 cuts", kind: "package", serviceId: service.id, uses: 3, discountBp: 0, priceCents: 200_000, validDays: 90 });
    const planId = (await loyaltyPage(salon)).plans[0]!.id;
    await sellPackage(salon, { branchId: branch.id, customerId: guest, planId, method: "CASH" });
    const code = await sellVoucher(salon, { branchId: branch.id, amountCents: 50_000, method: "CASH", forName: "", validDays: 30 });

    const billId = uuidv7();
    await runOp(salon, {
      opId: uuidv7(), type: "bill.create",
      payload: {
        id: billId, branchId: branch.id, number: "L-1", createdAt: new Date().toISOString(),
        customer: { id: guest, name: "Guest", phone: "+94771112233" },
        lines: [{ kind: "service", refId: service.id, name: "Cut", staffId: null, qty: 1, unitCents: 80_000 }, { kind: "service", refId: uuidv7(), name: "Colour", staffId: null, qty: 1, unitCents: 100_000 }],
        discount: null, taxes: [], taxInclusive: true, tipCents: 0, payments: [],
      },
    });
    const packageId = (await customerLoyalty(salon, guest)).packages[0]!.id;
    await redeem(salon, billId, { type: "package", packageId });
    await expect(redeem(salon, billId, { type: "package", packageId })).rejects.toThrow("invalid");
    await redeem(salon, billId, { type: "voucher", code: code.toLowerCase() });
    await expect(redeem(salon, billId, { type: "voucher", code })).rejects.toThrow("notFound");
    // Nothing redeemed can be refunded as money.
    await expect(refundBill(salon, billId, { amountCents: 100, method: "CASH", reason: "test" })).rejects.toThrow("invalid");
    await runOp(salon, {
      opId: uuidv7(), type: "bill.payment",
      payload: { billId, createdAt: new Date().toISOString(), payments: [{ id: uuidv7(), method: "CASH", amountCents: 50_000 }] },
    });

    expect((await customerLoyalty(salon, guest)).points).toBe(5);
    expect((await customerLoyalty(salon, friend)).points).toBe(50);
    expect(await db.forContext(salon.ctx, (tx) => cashTaken(tx, branch.id, colomboDate()))).toBe(300_000n);

    await voidBill(salon, billId, "mistake made");
    expect((await customerLoyalty(salon, guest)).points).toBe(0);
    expect((await customerLoyalty(salon, friend)).points).toBe(0);
    expect((await customerLoyalty(salon, guest)).packages[0]!.usesLeft).toBe(3);
    expect((await loyaltyPage(salon)).vouchers[0]!.balanceCents).toBe(50_000n);
  });
});
