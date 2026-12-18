"use server";

import { DomainError } from "@/domain/errors";
import { parseRupees } from "@/domain/money";
import { addExpense } from "@/domain/money-book";
import { addStock, addSupplier, saveProduct, setUsage } from "@/domain/stock";
import { colomboDate } from "@/lib/time";
import { run, text, type State } from "./run";

const cents = (v: string) => {
  const c = parseRupees(v || "0");
  if (c === null) throw new DomainError("invalid");
  return Number(c);
};

export async function productAction(id: string | null, _: State, f: FormData) {
  return run("catalog.manage", (w) =>
    saveProduct(w, id, {
      name: text(f, "name"), kind: text(f, "kind") as "retail", unit: text(f, "unit"), priceCents: cents(text(f, "price")),
      lowAt: Number(text(f, "lowAt") || "0"), supplierId: text(f, "supplierId") || null,
    }),
  );
}

export async function receiveAction(branchId: string, _: State, f: FormData) {
  return run("catalog.manage", async (w) => {
    const reason = text(f, "reason") as "purchase";
    const paidFrom = text(f, "paidFrom") as "drawer" | "petty" | "bank" | "";
    const cost = cents(text(f, "cost"));
    await addStock(w, { branchId, productId: text(f, "productId"), qty: Number(text(f, "qty")), reason, expiresOn: text(f, "expiresOn") || null });
    // Recording what it cost keeps the profit figures honest.
    if (paidFrom && cost > 0) {
      await addExpense(w, { branchId, date: colomboDate(), category: "Stock", amountCents: cost, paidFrom, note: "" });
    }
  });
}

export async function supplierAction(_: State, f: FormData) {
  return run("catalog.manage", (w) => addSupplier(w, text(f, "name"), text(f, "phone")));
}
export async function usageAction(_: State, f: FormData) {
  return run("catalog.manage", (w) => setUsage(w, text(f, "serviceId"), text(f, "productId"), Number(text(f, "qty"))));
}
