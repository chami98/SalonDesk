"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { z } from "zod";
import { acceptInvite } from "@/domain/invites";
import { createSalon, createSalonInput } from "@/domain/salon";
import { requireSignedIn, requireVerified } from "@/domain/session";
import { confirmTotp, disableTotp, startTotp, verifyTotpForSession } from "@/domain/totp";
import { LOCALE_COOKIE, toLocale } from "@/i18n/config";

// Server actions are public endpoints: each one authenticates and validates.
const code = z.string().max(20);

export async function setLocale(value: string) {
  (await cookies()).set(LOCALE_COOKIE, toLocale(value), { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  revalidatePath("/", "layout");
}

export async function createSalonAction(_: { error: boolean }, form: FormData) {
  const s = await requireVerified();
  const input = createSalonInput.safeParse(Object.fromEntries(form));
  if (!input.success) return { error: true };
  await createSalon(s.user.id, input.data);
  redirect("/setup/salon");
}

export async function acceptInviteAction(staffId: string) {
  const s = await requireVerified();
  if (await acceptInvite(s.user.id, z.uuid().parse(staffId))) redirect("/today");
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
