"use server";

import { decideDeposit, savePaymentSettings } from "@/domain/deposits";
import { DomainError } from "@/domain/errors";
import { saveImage } from "@/domain/media";
import { parseRupees } from "@/domain/money";
import { uploadDepositSlip } from "@/domain/public";
import { checked, run, text, type State } from "./run";

export async function depositAction(id: string, action: "received" | "reject" | "refund") {
  return run("booking.manage", (w) => decideDeposit(w, { id, action }));
}

export async function paymentSettingsAction(_: State, f: FormData) {
  return run("salon.manage", async (w) => {
    const file = f.get("qr");
    const qr = file instanceof File && file.size ? await saveImage(w, new Uint8Array(await file.arrayBuffer())) : undefined;
    const amount = parseRupees(text(f, "noShowDeposit") || "0");
    if (amount === null) throw new DomainError("invalid");
    await savePaymentSettings(
      w,
      {
        noShowThreshold: Number(text(f, "noShowThreshold")),
        noShowDepositCents: Number(amount),
        holdHours: Number(text(f, "holdHours")),
        bankDetails: text(f, "bankDetails"),
        payhereMerchantId: text(f, "payhereMerchantId"),
        payhereSecret: text(f, "payhereSecret"),
        payhereSandbox: checked(f, "payhereSandbox"),
      },
      qr,
    );
  });
}

/** Public: the secret booking link is the proof. */
export async function slipUploadAction(token: string, method: "bank" | "qr", form: FormData): Promise<State> {
  const file = form.get("file");
  try {
    if (!(file instanceof File)) throw new DomainError("invalid");
    await uploadDepositSlip(token, method, new Uint8Array(await file.arrayBuffer()));
    return { ok: true };
  } catch (e) {
    return { error: e instanceof DomainError ? e.code : "invalid" };
  }
}
