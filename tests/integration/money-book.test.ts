import { describe, expect, it } from "vitest";
import { db } from "@/db";
import { cashTaken } from "@/domain/billing";
import { addAdvance, addExpense, addRule, expenseBook, finaliseSalaries, profitAndLoss, salarySheet, savePay, topUpPetty } from "@/domain/money-book";
import { runOp } from "@/domain/ops";
import { colomboDate } from "@/lib/time";
import { uuidv7 } from "@/lib/uuid";
import { newSalon } from "./helpers";

describe("salaries, expenses and profit", () => {
  it("adds up, and stays put once finalised", async () => {
    const salon = await newSalon("Books");
    const month = colomboDate().slice(0, 7);
    const { branch, staff } = await db.forContext(salon.ctx, async (tx) => ({
      branch: await tx.branch.findFirstOrThrow(),
      staff: await tx.staffProfile.findFirstOrThrow(),
    }));
    await savePay(salon, staff.id, { basicCents: 3_000_000, allowanceCents: 0, epf: true });
    await addRule(salon, { kind: "service", staffId: null, refId: null, fromCents: null, basisPoints: 1000 });
    await runOp(salon, {
      opId: uuidv7(), type: "bill.create",
      payload: {
        id: uuidv7(), branchId: branch.id, number: "M-1", createdAt: new Date().toISOString(),
        lines: [{ kind: "service", refId: uuidv7(), name: "Colour", staffId: staff.id, qty: 1, unitCents: 1_000_000 }],
        discount: { kind: "percent", basisPoints: 1000 }, taxes: [], taxInclusive: true, tipCents: 0,
        payments: [{ id: uuidv7(), method: "CASH", amountCents: 900_000 }],
      },
    });
    await addAdvance(salon, { staffId: staff.id, date: colomboDate(), amountCents: 100_000, note: "" });

    const line = (await salarySheet(salon, month)).lines[0]!;
    expect(line).toMatchObject({ basic: 3_000_000, commission: 90_000, epfEmployee: 240_000, advances: 100_000, net: 2_750_000 });

    await topUpPetty(salon, { branchId: branch.id, amountCents: 50_000, fromDrawer: true });
    await addExpense(salon, { branchId: branch.id, date: colomboDate(), category: "Rent", amountCents: 200_000, paidFrom: "drawer", note: "" });
    await addExpense(salon, { branchId: branch.id, date: colomboDate(), category: "Supplies", amountCents: 20_000, paidFrom: "petty", note: "" });
    expect((await expenseBook(salon, month)).branches[0]!.petty).toBe(30_000n);
    expect(await db.forContext(salon.ctx, (tx) => cashTaken(tx, branch.id, colomboDate()))).toBe(650_000n);

    const pl = await profitAndLoss(salon, month);
    expect(pl).toMatchObject({ sales: 900_000, expenseTotal: 220_000, salaries: 3_090_000 + 360_000 + 90_000 });
    expect(pl.profit).toBe(900_000 - 220_000 - 3_540_000);

    await finaliseSalaries(salon, month);
    await expect(finaliseSalaries(salon, month)).rejects.toThrow("duplicate");
    await savePay(salon, staff.id, { basicCents: 9_000_000, allowanceCents: 0, epf: true });
    expect((await salarySheet(salon, month)).lines[0]!.basic).toBe(3_000_000);
    await expect(salarySheet({ ...salon, role: "MANAGER" }, month)).rejects.toThrow("forbidden");
  });
});
