"use server";

import { db } from "@/db";
import { closeDay, refundBill, voidBill, type METHODS } from "@/domain/billing";
import { DomainError } from "@/domain/errors";
import { parseRupees } from "@/domain/money";
import { authorize } from "@/domain/permissions";
import { z } from "zod";
import { checked, run, text, type State } from "./run";

export async function voidAction(billId: string, reason: string) {
  return run("bill.void", (w) => voidBill(w, z.uuid().parse(billId), String(reason)));
}
export async function refundAction(billId: string, input: { amountCents: number; method: (typeof METHODS)[number]; reason: string }) {
  return run("bill.void", (w) => refundBill(w, z.uuid().parse(billId), input));
}

const rupees = (v: string) => {
  const c = parseRupees(v || "0");
  if (c === null) throw new DomainError("invalid");
  return c;
};

export async function cashUpAction(branchId: string, date: string, _: State, f: FormData) {
  return run("bill.create", (w) =>
    closeDay(w, { branchId, date, openingCents: Number(rupees(text(f, "opening"))), countedCents: Number(rupees(text(f, "counted"))), note: text(f, "note") }),
  );
}

export async function saveBillingSettings(_: State, f: FormData) {
  return run("salon.manage", (w) =>
    db.forContext(w.ctx, (tx) =>
      tx.tenant.update({
        where: { id: w.ctx.tenantId },
        data: { taxInclusive: checked(f, "taxInclusive"), receiptFooter: text(f, "receiptFooter").trim().slice(0, 200) || null },
      }),
    ),
  );
}

export async function addTax(_: State, f: FormData) {
  return run("salon.manage", async (w) => {
    const name = z.string().trim().min(1).max(40).parse(text(f, "name"));
    const basisPoints = z.number().int().min(0).max(10_000).parse(Math.round(Number(text(f, "percent")) * 100));
    await db.forContext(w.ctx, (tx) => tx.taxRate.create({ data: { tenantId: w.ctx.tenantId, name, basisPoints } }));
  });
}
export async function removeTax(id: string) {
  return run("salon.manage", (w) => db.forContext(w.ctx, (tx) => tx.taxRate.deleteMany({ where: { id: z.uuid().parse(id) } })));
}

export async function addProduct(_: State, f: FormData) {
  return run("catalog.manage", async (w) => {
    authorize(w, "catalog.manage");
    const name = z.string().trim().min(1).max(80).parse(text(f, "name"));
    const priceCents = rupees(text(f, "price"));
    await db.forContext(w.ctx, (tx) => tx.product.create({ data: { tenantId: w.ctx.tenantId, name, priceCents } }));
  });
}
export async function hideProduct(id: string, hidden: boolean) {
  return run("catalog.manage", (w) => db.forContext(w.ctx, (tx) => tx.product.updateMany({ where: { id: z.uuid().parse(id) }, data: { hidden } })));
}

export async function savePrinter(branchId: string, _: State, f: FormData) {
  return run("branch.manage", async (w) => {
    const data = z.object({ widthMm: z.union([z.literal(58), z.literal(80)]), method: z.enum(["system", "bluetooth", "usb"]) })
      .parse({ widthMm: Number(text(f, "widthMm")), method: text(f, "method") });
    await db.forContext(w.ctx, (tx) =>
      tx.printer.upsert({
        where: { branchId: z.uuid().parse(branchId) },
        create: { branchId, tenantId: w.ctx.tenantId, ...data },
        update: data,
      }),
    );
  });
}
