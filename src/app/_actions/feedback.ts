"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { DomainError } from "@/domain/errors";
import { markHandled, saveFollowUps, submitRating } from "@/domain/feedback";
import { checked, run, text, type State } from "./run";

export async function followUpAction(_: State, f: FormData) {
  return run("salon.manage", (w) =>
    saveFollowUps(w, {
      askRating: checked(f, "askRating"), googleReviewUrl: text(f, "googleReviewUrl").trim(),
      rebookAfterDays: Number(text(f, "rebookAfterDays") || "0"), birthday: checked(f, "birthday"), dailySummary: checked(f, "dailySummary"),
    }),
  );
}
export async function handledAction(billId: string) {
  return run("feedback.view", (w) => markHandled(w, billId));
}

/** Public: the signed token in the link is the proof. */
export async function rateAction(token: string, f: FormData) {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  try {
    await submitRating(token, { rating: Number(text(f, "rating")), comment: text(f, "comment") }, ip);
  } catch (e) {
    if (!(e instanceof DomainError) || e.code !== "duplicate") redirect(`/r/${token}?failed=1`);
  }
  redirect(`/r/${token}`);
}
