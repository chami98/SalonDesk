"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { adminOverview, answerTicket, decidePayment, deleteSalon, grantPlan, savePlan } from "@/domain/admin";
import { DomainError } from "@/domain/errors";
import { requireAdmin } from "@/domain/session";
import { text, type State } from "./run";

async function asAdmin(work: (admin: { userId: string }) => Promise<unknown>): Promise<State> {
  const admin = await requireAdmin();
  try {
    await work(admin);
  } catch (e) {
    return { error: e instanceof DomainError ? e.code : "invalid" };
  }
  revalidatePath("/admin", "layout");
  return { ok: true };
}

export async function decideAction(tenantId: string, paymentId: string, approve: boolean) {
  return asAdmin((a) => decidePayment(a, tenantId, paymentId, approve));
}
export async function deleteSalonAction(tenantId: string) {
  const state = await asAdmin((a) => deleteSalon(a, tenantId));
  // The salon's page no longer exists.
  if (state.ok) redirect("/admin/salons");
  return state;
}
export async function grantAction(tenantId: string, _: State, f: FormData) {
  return asAdmin((a) => grantPlan(a, tenantId, { planId: text(f, "planId"), paidUntil: text(f, "paidUntil"), reason: text(f, "reason") }));
}
export async function answerAction(tenantId: string, ticketId: string, _: State, f: FormData) {
  return asAdmin((a) => answerTicket(a, tenantId, ticketId, text(f, "reply"), f.get("close") === "on"));
}
export async function planAction(id: string, _: State, f: FormData) {
  return asAdmin(async () => {
    const plans = (await adminOverview()).plans;
    if (!plans.some((p) => p.id === id)) throw new DomainError("notFound");
    await savePlan(id, {
      priceCents: Math.round(Number(text(f, "price")) * 100),
      maxBranches: Number(text(f, "maxBranches")),
      maxStaff: Number(text(f, "maxStaff")),
      smsCap: Number(text(f, "smsCap")),
      features: f.getAll("features").map(String),
    });
  });
}
