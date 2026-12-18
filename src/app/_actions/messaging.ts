"use server";

import {
  connectSms, disconnectSms, optOut, previewCampaign, savePreferences, saveTemplate, sendCampaign,
  type Audience,
} from "@/domain/messaging";
import { redirect } from "next/navigation";
import { DomainError } from "@/domain/errors";
import { requireWorkspace } from "@/domain/session";
import { run, text, type State } from "./run";

export async function connectAction(_: State, f: FormData) {
  return run("salon.manage", (w) =>
    connectSms(w, {
      provider: text(f, "provider") as "textlk",
      senderId: text(f, "senderId"),
      apiKey: text(f, "apiKey"),
      userId: text(f, "userId"),
      testPhone: text(f, "testPhone"),
    }),
  );
}
export async function disconnectAction() {
  return run("salon.manage", disconnectSms);
}
export async function preferencesAction(_: State, f: FormData) {
  return run("salon.manage", (w) =>
    savePreferences(w, {
      language: text(f, "language") as "en",
      reminderHours: Number(text(f, "reminderHours")),
      centsPerSegment: Math.round(Number(text(f, "price")) * 100),
    }),
  );
}
export async function templateAction(kind: string, language: string, _: State, f: FormData) {
  return run("salon.manage", (w) => saveTemplate(w, { kind: kind as "receipt", language: language as "en", body: text(f, "body") }));
}

export async function previewAction(audience: Audience, body: string) {
  const workspace = await requireWorkspace("salon.manage");
  try {
    return { preview: await previewCampaign(workspace, { audience, body }) };
  } catch (e) {
    return { error: e instanceof DomainError ? e.code : ("invalid" as const) };
  }
}
export async function campaignAction(audience: Audience, body: string) {
  return run("salon.manage", (w) => sendCampaign(w, { audience, body }));
}

/** Public: the signed token in the link is the proof. */
export async function optOutAction(token: string) {
  if (!(await optOut(token))) redirect(`/u/${token}?failed=1`);
  redirect(`/u/${token}?done=1`);
}
