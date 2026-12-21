"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { z } from "zod";
import { moveTo } from "@/domain/first-run";
import { acceptInvite } from "@/domain/invites";
import { findWorkspace } from "@/domain/membership";
import { requireSignedIn, requireVerified } from "@/domain/session";
import { confirmTotp, disableTotp, startTotp, verifyTotpForSession } from "@/domain/totp";

// Server actions are public endpoints: each one authenticates and validates.
const code = z.string().max(20);

export async function acceptInviteAction(staffId: string) {
  const s = await requireVerified();
  const id = z.uuid().parse(staffId);
  // Saved first, so someone who joins still gets the introduction if the next request is lost.
  if (!(await findWorkspace(s.user.id))) await moveTo(s.user.id, "profile", true);
  await acceptInvite(s.user.id, id);
  redirect("/welcome");
}

export async function verifyTotpAction(_: { error: boolean }, form: FormData) {
  const s = await requireSignedIn();
  const input = code.safeParse(form.get("code"));
  if (!input.success || !(await verifyTotpForSession(s.user.id, s.session.id, input.data))) {
    return { error: true };
  }
  redirect("/today");
}

export async function startTotpAction() {
  const s = await requireVerified();
  const started = await startTotp(s.user.id, s.user.phoneNumber ?? s.user.email);
  if (!started) return null;
  return { secret: started.secret, qr: await QRCode.toDataURL(started.uri, { margin: 2, width: 240 }) };
}

export async function confirmTotpAction(value: string) {
  const s = await requireVerified();
  return confirmTotp(s.user.id, s.session.id, code.parse(value));
}

export async function disableTotpAction(value: string) {
  const s = await requireVerified();
  const ok = await disableTotp(s.user.id, code.parse(value));
  if (ok) revalidatePath("/more/security");
  return ok;
}
