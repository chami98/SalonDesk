"use server";

import { DomainError } from "@/domain/errors";
import { addAdvance, addExpense, addRule, finaliseSalaries, removeExpense, removeRule, savePay, saveRates, topUpPetty } from "@/domain/money-book";
import { parseRupees } from "@/domain/money";
import { colomboDate } from "@/lib/time";
import { checked, run, text, type State } from "./run";

const cents = (v: string) => {
  const c = parseRupees(v || "0");
  if (c === null) throw new DomainError("invalid");
  return Number(c);
};
const points = (v: string) => Math.round(Number(v) * 100);

export async function finaliseAction(month: string) {
  return run("money.manage", (w) => finaliseSalaries(w, month));
}
export async function expenseAction(_: State, f: FormData) {
  return run("expenses.add", (w) =>
    addExpense(w, {
      branchId: text(f, "branchId"), date: text(f, "date") || colomboDate(), category: text(f, "category"),
      amountCents: cents(text(f, "amount")), paidFrom: text(f, "paidFrom") as "drawer", note: text(f, "note"),
    }),
  );
}
export async function removeExpenseAction(id: string) {
  return run("money.manage", (w) => removeExpense(w, id));
}
export async function topUpAction(_: State, f: FormData) {
  return run("expenses.add", (w) => topUpPetty(w, { branchId: text(f, "branchId"), amountCents: cents(text(f, "amount")), fromDrawer: checked(f, "fromDrawer") }));
}
export async function ruleAction(_: State, f: FormData) {
  return run("money.manage", (w) => {
    const [kind, refId] = text(f, "item").split(":");
    return addRule(w, {
      kind: kind as "service",
      refId: refId || null,
      staffId: text(f, "staffId") || null,
      fromCents: text(f, "from") ? cents(text(f, "from")) : null,
      basisPoints: points(text(f, "percent")),
    });
  });
}
export async function removeRuleAction(id: string) {
  return run("money.manage", (w) => removeRule(w, id));
}
export async function payAction(staffId: string, _: State, f: FormData) {
  return run("money.manage", (w) => savePay(w, staffId, { basicCents: cents(text(f, "basic")), allowanceCents: cents(text(f, "allowance")), epf: checked(f, "epf") }));
}
export async function advanceAction(_: State, f: FormData) {
  return run("money.manage", (w) => addAdvance(w, { staffId: text(f, "staffId"), date: text(f, "date"), amountCents: cents(text(f, "amount")), note: text(f, "note") }));
}
export async function ratesAction(_: State, f: FormData) {
  return run("money.manage", (w) =>
    saveRates(w, {
      epfEmployeeBp: points(text(f, "epfEmployee")), epfEmployerBp: points(text(f, "epfEmployer")),
      etfEmployerBp: points(text(f, "etf")), epfOnCommission: checked(f, "onCommission"),
    }),
  );
}
