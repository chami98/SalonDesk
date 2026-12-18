"use server";

import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { DEFAULT_TERMS } from "@/config/event-terms";
import type { Language } from "@/config/message-templates";
import {
  addLine, addPackage, addPayment, createEvent, hidePackage, markPaid, removeLine, removePayment, saveDetails, setEventStatus, suggestSchedule,
} from "@/domain/events";
import { DomainError } from "@/domain/errors";
import { parseRupees } from "@/domain/money";
import { requireWorkspace } from "@/domain/session";
import { toMinutes } from "@/lib/time";
import { checked, run, text, type State } from "./run";

const cents = (v: string) => {
  const c = parseRupees(v || "0");
  if (c === null) throw new DomainError("invalid");
  return Number(c);
};
const optional = (v: string) => (v ? v : null);

export async function createEventAction(_: State, f: FormData): Promise<State> {
  const workspace = await requireWorkspace("events.manage");
  const locale = (await getLocale()) as Language;
  let id: string;
  try {
    id = await createEvent(
      workspace,
      { branchId: text(f, "branchId"), kind: text(f, "kind") as "BRIDE", date: text(f, "date"), customerName: text(f, "name"), phone: text(f, "phone"), venue: text(f, "venue") },
      DEFAULT_TERMS[locale],
    );
  } catch (e) {
    return { error: e instanceof DomainError ? e.code : "invalid" };
  }
  redirect(`/events/${id}`);
}

export async function detailsAction(id: string, _: State, f: FormData) {
  return run("events.manage", (w) =>
    saveDetails(w, id, {
      date: text(f, "date"), venue: text(f, "venue"), travelCents: cents(text(f, "travel")), travelMin: Number(text(f, "travelMin") || "0"),
      discountCents: cents(text(f, "discount")), terms: text(f, "terms"), notes: text(f, "notes"),
    }),
  );
}

export async function lineAction(eventId: string, _: State, f: FormData) {
  return run("events.manage", (w) =>
    addLine(w, eventId, {
      person: text(f, "person"),
      packageId: optional(text(f, "packageId")),
      description: text(f, "description"),
      qty: Number(text(f, "qty") || "1"),
      unitCents: text(f, "price") ? cents(text(f, "price")) : null,
      staffId: optional(text(f, "staffId")),
      date: text(f, "date"),
      startMin: text(f, "time") ? toMinutes(text(f, "time")) : null,
      durationMin: text(f, "duration") ? Number(text(f, "duration")) : null,
      atVenue: checked(f, "atVenue"),
    }),
  );
}
export async function removeLineAction(eventId: string, lineId: string) {
  return run("events.manage", (w) => removeLine(w, eventId, lineId));
}

export async function stageAction(eventId: string, _: State, f: FormData) {
  return run("events.manage", (w) => addPayment(w, eventId, { label: text(f, "label"), dueDate: text(f, "dueDate"), amountCents: cents(text(f, "amount")) }));
}
export async function suggestAction(eventId: string) {
  const t = await getTranslations("events");
  return run("events.manage", (w) => suggestSchedule(w, eventId, { advance: t("advance"), balance: t("balanceStage") }));
}
export async function paidAction(eventId: string, paymentId: string, method: "CASH" | "CARD" | "BANK" | "QR") {
  return run("events.manage", (w) => markPaid(w, eventId, paymentId, method));
}
export async function removeStageAction(eventId: string, paymentId: string) {
  return run("events.manage", (w) => removePayment(w, eventId, paymentId));
}
export async function statusAction(id: string, status: "QUOTE" | "CONFIRMED" | "DONE" | "CANCELLED") {
  return run("events.manage", (w) => setEventStatus(w, id, status));
}

export async function packageAction(_: State, f: FormData) {
  return run("catalog.manage", (w) =>
    addPackage(w, {
      kind: text(f, "kind") as "BRIDE", name: text(f, "name"), includes: text(f, "includes"),
      priceCents: cents(text(f, "price")), durationMin: Number(text(f, "duration")),
    }),
  );
}
export async function hidePackageAction(id: string, hidden: boolean) {
  return run("catalog.manage", (w) => hidePackage(w, id, hidden));
}
