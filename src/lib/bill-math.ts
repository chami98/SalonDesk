// One calculation for the offline screen and the server. Integer cents throughout.

export type MathLine = { qty: number; unitCents: number; discountCents?: number };
export type Discount = { kind: "amount"; cents: number } | { kind: "percent"; basisPoints: number } | null;
export type Tax = { name: string; basisPoints: number };

export type Totals = {
  lineTotals: number[];
  subtotal: number;
  discount: number;
  taxes: { name: string; cents: number }[];
  tax: number;
  total: number;
  tip: number;
  due: number;
};

const share = (amount: number, basisPoints: number) => Math.round((amount * basisPoints) / 10_000);

export function billTotals(lines: MathLine[], discount: Discount, taxes: Tax[], inclusive: boolean, tipCents = 0): Totals {
  const lineTotals = lines.map((l) => Math.max(0, l.qty * l.unitCents - (l.discountCents ?? 0)));
  const subtotal = lineTotals.reduce((a, b) => a + b, 0);
  const wanted = !discount ? 0 : discount.kind === "amount" ? discount.cents : share(subtotal, discount.basisPoints);
  const off = Math.min(subtotal, Math.max(0, wanted));
  const net = subtotal - off;

  const rate = taxes.reduce((a, t) => a + t.basisPoints, 0);
  // Inclusive prices already contain the tax; exclusive prices have it added.
  const combined = !rate ? 0 : inclusive ? net - Math.round((net * 10_000) / (10_000 + rate)) : share(net, rate);
  let left = combined;
  const parts = taxes.map((t, i) => {
    const cents = i === taxes.length - 1 ? left : rate ? Math.round((combined * t.basisPoints) / rate) : 0;
    left -= cents;
    return { name: t.name, cents };
  });
  const total = inclusive ? net : net + combined;
  const tip = Math.max(0, tipCents);
  return { lineTotals, subtotal, discount: off, taxes: parts, tax: combined, total, tip, due: total + tip };
}

export const billStatus = (due: number, paid: number) => (paid >= due ? "PAID" : paid > 0 ? "PARTIAL" : "UNPAID");

/** Ways of paying that use something bought or earned earlier, so no new money arrives. */
export const REDEMPTIONS = ["VOUCHER", "POINTS", "PACKAGE"] as const;
/** False for deposits too: their money is counted on the day it arrived. */
export const isNewMoney = (method: string) => method !== "DEPOSIT" && !(REDEMPTIONS as readonly string[]).includes(method);
