import { describe, expect, it } from "vitest";
import { db } from "@/db";
import { voidBill } from "@/domain/billing";
import { applyTemplate } from "@/domain/catalog";
import { runOp } from "@/domain/ops";
import { addStock, saveProduct, setUsage, stockPage } from "@/domain/stock";
import { expiringOnShelf } from "@/lib/stock-math";
import { addDays, colomboDate } from "@/lib/time";
import { uuidv7 } from "@/lib/uuid";
import { newSalon } from "./helpers";

it("assumes the oldest stock is used first", () => {
  const deliveries = [{ qty: 5, expiresOn: "2027-01-10" }, { qty: 5, expiresOn: "2027-06-01" }];
  expect(expiringOnShelf(7, deliveries, "2027-02-01")).toEqual([{ qty: 2, expiresOn: "2027-01-10" }]);
  expect(expiringOnShelf(5, deliveries, "2027-02-01")).toEqual([]);
});

describe("stock", () => {
  it("falls with sales and service use, returns on void, and warns", async () => {
    const salon = await newSalon("Stock");
    await applyTemplate(salon, "gents");
    const { branch, service } = await db.forContext(salon.ctx, async (tx) => ({
      branch: await tx.branch.findFirstOrThrow(),
      service: await tx.service.findFirstOrThrow({ where: { nameEn: "Gents haircut" } }),
    }));
    const base = { supplierId: null, priceCents: 1000 };
    await saveProduct(salon, null, { ...base, name: "Gel", kind: "retail", unit: "item", lowAt: 2 });
    await saveProduct(salon, null, { ...base, name: "Spray", kind: "backbar", unit: "ml", lowAt: 100 });
    const [gel, spray] = (await stockPage(salon)).products;
    await addStock(salon, { branchId: branch.id, productId: gel!.id, qty: 5, reason: "purchase", expiresOn: addDays(colomboDate(), 10) });
    await addStock(salon, { branchId: branch.id, productId: spray!.id, qty: 500, reason: "purchase", expiresOn: null });
    await setUsage(salon, service.id, spray!.id, 20);

    const id = uuidv7();
    const line = { staffId: null, unitCents: 1000 };
    await runOp(salon, {
      opId: uuidv7(), type: "bill.create",
      payload: {
        id, branchId: branch.id, number: "S-1", createdAt: new Date().toISOString(),
        lines: [{ ...line, kind: "product", refId: gel!.id, name: "Gel", qty: 3 }, { ...line, kind: "service", refId: service.id, name: "Cut", qty: 2 }],
        discount: null, taxes: [], taxInclusive: true, tipCents: 0, payments: [{ id: uuidv7(), method: "CASH", amountCents: 5000 }],
      },
    });
    const levels = async () => (await stockPage(salon)).products.map((p) => [p.name, p.onHand, p.low, p.expiring.length]);
    expect(await levels()).toEqual([["Gel", 2, true, 1], ["Spray", 460, false, 0]]);
    await voidBill(salon, id, "mistake made");
    expect(await levels()).toEqual([["Gel", 5, false, 1], ["Spray", 500, false, 0]]);
    await expect(stockPage({ ...salon, role: "RECEPTIONIST" })).rejects.toThrow("forbidden");
  });
});
