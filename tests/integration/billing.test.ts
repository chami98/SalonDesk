import { beforeAll, describe, expect, it } from "vitest";
import { db, identityDb } from "@/db";
import { closeDay, refundBill, voidBill } from "@/domain/billing";
import { applyTemplate } from "@/domain/catalog";
import { processDue } from "@/domain/messaging";
import { runOp } from "@/domain/ops";
import { snapshot } from "@/domain/snapshot";
import { colomboDate } from "@/lib/time";
import { uuidv7 } from "@/lib/uuid";
import { newSalon } from "./helpers";

let salon: Awaited<ReturnType<typeof newSalon>>;
let branchId: string;
let service: { id: string };
let n = 0;

beforeAll(async () => {
  salon = await newSalon("Billing");
  await applyTemplate(salon, "gents");
  branchId = (await db.forContext(salon.ctx, (tx) => tx.branch.findFirstOrThrow())).id;
  service = await db.forContext(salon.ctx, (tx) => tx.service.findFirstOrThrow({ where: { nameEn: "Gents haircut" } }));
});

function bill(over: Record<string, unknown> = {}, paid = 80_000, method = "CASH") {
  return {
    opId: uuidv7(),
    type: "bill.create",
    payload: {
      id: uuidv7(), branchId, number: `KAN-A-${++n}`, createdAt: new Date().toISOString(),
      lines: [{ kind: "service", refId: service.id, name: "Gents haircut", staffId: null, qty: 1, unitCents: 80_000 }],
      discount: null, taxes: [], taxInclusive: true, tipCents: 0,
      payments: paid ? [{ id: uuidv7(), method, amountCents: paid }] : [],
      ...over,
    },
  };
}
const row = (id: string) => db.forContext(salon.ctx, (tx) => tx.bill.findUniqueOrThrow({ where: { id }, include: { payments: true } }));

describe("bills", () => {
  it("records an offline bill once, however often it is sent", async () => {
    const op = bill();
    await Promise.all([runOp(salon, op), runOp(salon, op)]);
    await runOp(salon, op);
    const b = await row(op.payload.id);
    expect([b.status, b.paidCents, b.payments.length]).toEqual(["PAID", 80_000n, 1]);
  });

  it("is kept even when its booking, stylist and number have problems", async () => {
    const first = bill();
    await runOp(salon, first);
    const op = bill({ number: first.payload.number, bookingId: uuidv7(), lines: [{ kind: "service", refId: service.id, name: "Cut", staffId: uuidv7(), qty: 1, unitCents: 70_000 }] }, 70_000);
    expect((await runOp(salon, op)).ok).toBe(true);
    const b = await row(op.payload.id);
    expect(b.number).toMatch(new RegExp(`^${first.payload.number}-`));
    expect(b.totalCents).toBe(70_000n); // the price shown at the counter
    const audit = await db.forContext(salon.ctx, (tx) => tx.auditLog.findFirst({ where: { action: "bill.price_changed", entityId: op.payload.id } }));
    expect(audit).not.toBeNull();
  });

  it("keeps credit, and never collects more than is owed", async () => {
    const op = bill({ customer: { id: uuidv7(), name: "Credit Kamal", phone: "0712223333" } }, 30_000);
    await runOp(salon, op);
    expect((await row(op.payload.id)).status).toBe("PARTIAL");
    const pay = (amountCents: number) => ({
      opId: uuidv7(), type: "bill.payment",
      payload: { billId: op.payload.id, createdAt: new Date().toISOString(), payments: [{ id: uuidv7(), method: "CASH", amountCents }] },
    });
    const results = await Promise.all([runOp(salon, pay(50_000)), runOp(salon, pay(50_000))]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect((await row(op.payload.id)).status).toBe("PAID");
  });

  it("voids and refunds with a reason, only for owners and managers", async () => {
    const a = bill();
    const b = bill();
    await runOp(salon, a);
    await runOp(salon, b);
    const cashier = { ...salon, role: "RECEPTIONIST" as const };
    await expect(voidBill(cashier, a.payload.id, "mistake")).rejects.toThrow("forbidden");
    await expect(voidBill(salon, a.payload.id, "")).rejects.toThrow();
    await voidBill(salon, a.payload.id, "entered twice");
    await expect(refundBill(salon, b.payload.id, { amountCents: 90_000, method: "CASH", reason: "too much" })).rejects.toThrow("invalid");
    await refundBill(salon, b.payload.id, { amountCents: 20_000, method: "CASH", reason: "unhappy" });
    await expect(voidBill(salon, b.payload.id, "after refund")).rejects.toThrow("invalid");
    await expect(db.forContext(salon.ctx, (tx) => tx.bill.deleteMany())).rejects.toThrow();
  });

  it("reconciles the drawer: cash taken less cash refunded, ignoring voids", async () => {
    await runOp(salon, bill({}, 80_000, "CARD"));
    const bills = await db.forContext(salon.ctx, (tx) => tx.bill.findMany({ include: { payments: true, refunds: true } }));
    const cash = bills.filter((b) => b.status !== "VOID").flatMap((b) => b.payments).filter((p) => p.method === "CASH").reduce((s, p) => s + p.amountCents, 0n);
    const back = bills.flatMap((b) => b.refunds).reduce((s, r) => s + r.amountCents, 0n);
    const result = await closeDay(salon, { branchId, date: colomboDate(), openingCents: 500_000, countedCents: 500_000, note: "" });
    expect(result.expected).toBe(500_000n + cash - back);
  });

  it("gives each device its own code and texts a receipt", async () => {
    const one = await snapshot(salon, undefined, uuidv7());
    const two = await snapshot(salon, undefined, uuidv7());
    expect([one.deviceCode, two.deviceCode]).toEqual(["A", "B"]);
    const op = bill();
    await runOp(salon, op);
    const to = "+94713334444";
    await runOp(salon, { opId: uuidv7(), type: "receipt.sms", payload: { billId: op.payload.id, phone: to } });
    await processDue();
    const sent = await identityDb.devMessage.findFirstOrThrow({ where: { recipient: to }, orderBy: { createdAt: "desc" } });
    expect(sent.body).toContain("Rs 800");
    expect((await snapshot({ ...salon, role: "STYLIST" })).bills).toEqual([]);
  });
});
