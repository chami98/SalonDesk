import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/db";
import { refundBill, voidBill } from "@/domain/billing";
import { applyTemplate } from "@/domain/catalog";
import { runOp } from "@/domain/ops";
import { auditTrail, report } from "@/domain/reports";
import { parseRange } from "@/lib/range";
import { uuidv7 } from "@/lib/uuid";
import { newSalon } from "./helpers";

let salon: Awaited<ReturnType<typeof newSalon>>;
let branchId: string;

async function bill(n: number, cents: number, paid: number, method: string) {
  const id = uuidv7();
  const result = await runOp(salon, {
    opId: uuidv7(),
    type: "bill.create",
    payload: {
      id, branchId, number: `R-A-${n}`, createdAt: new Date().toISOString(),
      customer: { id: uuidv7(), name: "Ruwan", phone: "0771110000" },
      lines: [{ kind: "service", refId: uuidv7(), name: "Cut", staffId: null, qty: 1, unitCents: cents }],
      discount: null, taxes: [], taxInclusive: true, tipCents: 0,
      payments: paid ? [{ id: uuidv7(), method, amountCents: paid }] : [],
    },
  });
  expect(result.ok).toBe(true);
  return id;
}

beforeAll(async () => {
  salon = await newSalon("Figures");
  await applyTemplate(salon, "gents");
  branchId = (await db.forContext(salon.ctx, (tx) => tx.branch.findFirstOrThrow())).id;
  await bill(1, 100_000, 100_000, "CASH");
  const card = await bill(2, 50_000, 50_000, "CARD");
  await bill(3, 40_000, 10_000, "CASH");
  const gone = await bill(4, 999_900, 999_900, "CASH");
  await voidBill(salon, gone, "test entry");
  await refundBill(salon, card, { amountCents: 20_000, method: "CARD", reason: "unhappy" });
});

describe("reports", () => {
  it("reconciles with the bills", async () => {
    const f = await report(salon, parseRange({ range: "today" }));
    expect(f).toMatchObject({ bills: 3, voided: 1, gross: 190_000, collected: 160_000, refunded: 20_000, net: 140_000, outstanding: 30_000 });
    expect(f.methods.reduce((n, m) => n + m.cents, 0)).toBe(f.collected);
    expect(f.items).toEqual([{ key: "Cut", count: 3, cents: 190_000 }]);
    expect(f.topCustomers[0]).toMatchObject({ key: "Ruwan", count: 3 });
  });

  it("is empty for another salon and closed to the front desk", async () => {
    const other = await newSalon("Nosy");
    expect((await report(other, parseRange({ range: "30" }))).bills).toBe(0);
    await expect(report({ ...salon, role: "RECEPTIONIST" }, parseRange({}))).rejects.toThrow("forbidden");
  });

  it("shows the activity log to owners only", async () => {
    expect((await auditTrail(salon, 0)).rows.map((r) => r.action)).toContain("bill.voided");
    await expect(auditTrail({ ...salon, role: "MANAGER" }, 0)).rejects.toThrow("forbidden");
  });
});
