"use server";

import { redirect } from "next/navigation";
import { DomainError } from "@/domain/errors";
import { addPlan, hidePlan, redeem, saveLoyalty, sellPackage, sellVoucher, setReferrer, voidSale, voucherBalance } from "@/domain/loyalty";
import { parseRupees } from "@/domain/money";
import { run, text, type State } from "./run";

const cents = (v: string) => {
  const c = parseRupees(v || "0");
  if (c === null) throw new DomainError("invalid");
  return Number(c);
};

export async function loyaltySettingsAction(_: State, f: FormData) {
  return run("salon.manage", (w) =>
    saveLoyalty(w, {
      pointsPer100: Number(text(f, "pointsPer100") || "0"),
      pointValueCents: cents(text(f, "pointValue")),
      referralPoints: Number(text(f, "referralPoints") || "0"),
    }),
  );
}
export async function planAction(_: State, f: FormData) {
  return run("catalog.manage", (w) =>
    addPlan(w, {
      name: text(f, "name"), kind: text(f, "kind") as "package", serviceId: text(f, "serviceId") || null,
      uses: Number(text(f, "uses") || "0"), discountBp: Math.round(Number(text(f, "discount") || "0") * 100),
      priceCents: cents(text(f, "price")), validDays: Number(text(f, "validDays")),
    }),
  );
}
export async function hidePlanAction(id: string) {
  return run("catalog.manage", (w) => hidePlan(w, id));
}
export async function voucherAction(_: State, f: FormData) {
  return run("bill.create", (w) =>
    sellVoucher(w, {
      branchId: text(f, "branchId"), amountCents: cents(text(f, "amount")), method: text(f, "method") as "CASH",
      forName: text(f, "forName"), validDays: Number(text(f, "validDays")),
    }),
  );
}
export async function sellPackageAction(customerId: string, _: State, f: FormData) {
  return run("bill.create", (w) =>
    sellPackage(w, { customerId, branchId: text(f, "branchId"), planId: text(f, "planId"), method: text(f, "method") as "CASH" }),
  );
}
export async function voidSaleAction(id: string) {
  return run("bill.void", (w) => voidSale(w, id));
}
export async function referrerAction(customerId: string, _: State, f: FormData) {
  return run("customers.view", (w) => setReferrer(w, customerId, text(f, "referrerId") || null));
}
export async function redeemAction(billId: string, _: State, f: FormData) {
  const result = await run("bill.create", (w) => {
    const type = text(f, "type");
    return redeem(w, billId,
      type === "voucher" ? { type, code: text(f, "code") }
      : type === "points" ? { type, points: Number(text(f, "points")) }
      : { type: "package", packageId: text(f, "packageId") });
  });
  if (result.ok) redirect("/bills");
  return result;
}

export async function checkVoucherAction(code: string): Promise<State & { balanceCents?: number }> {
  let balanceCents: number | undefined;
  const state = await run("bill.create", async (w) => {
    balanceCents = await voucherBalance(w, String(code));
  });
  return { ...state, balanceCents };
}

/** Like redeemAction, but stays on the billing screen. */
export async function payVoucherAction(billId: string, code: string): Promise<State> {
  return run("bill.create", (w) => redeem(w, String(billId), { type: "voucher", code: String(code) }));
}
