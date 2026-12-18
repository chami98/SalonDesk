"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { eraseCustomer } from "@/domain/privacy";
import { DomainError } from "@/domain/errors";
import { completeTestPayment, requestSalonDeletion, startOnlinePayment, uploadSlip } from "@/domain/subscriptions";
import { requireWorkspace } from "@/domain/session";
import { run, text, type State } from "./run";

export async function slipAction(form: FormData): Promise<State> {
  return run("salon.manage", async (w) => {
    const file = form.get("file");
    if (!(file instanceof File)) throw new DomainError("invalid");
    await uploadSlip(w, { planId: text(form, "planId"), months: Number(text(form, "months")) }, new Uint8Array(await file.arrayBuffer()));
  });
}

export async function payOnlineAction(planId: string, months: number) {
  const workspace = await requireWorkspace("salon.manage");
  let id: string;
  try {
    id = await startOnlinePayment(workspace, { planId, months });
  } catch (e) {
    return { error: e instanceof DomainError ? e.code : ("invalid" as const) };
  }
  redirect(`/more/subscription?pay=${id}`);
}

export async function testPayAction(paymentId: string) {
  const state = await run("salon.manage", (w) => completeTestPayment(w, paymentId));
  if (state.ok) redirect("/more/subscription");
  return state;
}

export async function deletionAction(wanted: boolean, _: State, f: FormData) {
  return run("salon.manage", (w) => requestSalonDeletion(w, text(f, "name"), wanted));
}

export async function eraseAction(customerId: string) {
  return run("customers.erase", (w) => eraseCustomer(w, z.uuid().parse(customerId)));
}
