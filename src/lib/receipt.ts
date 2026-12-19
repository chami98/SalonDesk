import type { SnapBill, Snapshot } from "@/offline/types";
import { formatLkr } from "@/domain/money";
import { formatDate } from "./format";
import { timeLabel } from "./time";

export type Row = { left: string; right?: string; bold?: boolean; center?: boolean; big?: boolean } | "rule";
export type Labels = { locale: string; bill: string; subtotal: string; discount: string; tax: string; tip: string; total: string; paid: string; balance: string; thanks: string; method: Record<string, string> };

const money = (c: number) => formatLkr(BigInt(c)).replace("Rs ", "");

/** The receipt as rows, shared by screen, thermal printer and messages. */
export function receiptRows(data: Snapshot, bill: SnapBill, l: Labels): Row[] {
  const branch = data.branches.find((b) => b.id === bill.branchId);
  const rows: Row[] = [{ left: data.salon.name, center: true, bold: true, big: true }];
  for (const line of [branch?.name, branch?.address, branch?.phone ?? data.salon.phone]) if (line) rows.push({ left: line, center: true });
  rows.push("rule", { left: `${l.bill} ${bill.number}` }, { left: `${formatDate(bill.createdAt, l.locale)} ${timeLabel(bill.createdAt)}` }, "rule");
  for (const x of bill.lines) rows.push({ left: x.qty > 1 ? `${x.name} x${x.qty}` : x.name, right: money(x.totalCents) });
  rows.push("rule");
  if (bill.discountCents || (!bill.taxInclusive && bill.taxCents)) rows.push({ left: l.subtotal, right: money(bill.subtotalCents) });
  if (bill.discountCents) rows.push({ left: l.discount, right: `-${money(bill.discountCents)}` });
  if (bill.taxCents) rows.push({ left: l.tax, right: money(bill.taxCents) });
  if (bill.tipCents) rows.push({ left: l.tip, right: money(bill.tipCents) });
  rows.push({ left: l.total, right: money(bill.totalCents + bill.tipCents), bold: true, big: true });
  for (const p of bill.payments) rows.push({ left: l.method[p.method] ?? p.method, right: money(p.amountCents) });
  const balance = bill.totalCents + bill.tipCents - bill.paidCents;
  if (balance > 0) rows.push({ left: l.balance, right: money(balance), bold: true });
  rows.push("rule", { left: data.salon.receiptFooter || l.thanks, center: true });
  return rows;
}

export const receiptText = (rows: Row[]) =>
  rows.map((r) => (r === "rule" ? "----------------" : r.right ? `${r.left}: ${r.right}` : r.left)).join("\n");
