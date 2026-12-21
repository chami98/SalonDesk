"use server";

import { revalidatePath } from "next/cache";
import { WEEKDAYS } from "@/domain/schedule";
import { advance, completeOnboarding, completeTour, type StepError } from "@/domain/first-run";
import { requireVerified } from "@/domain/session";
import { checked, text } from "./run";

// Public endpoints: each acts only on the signed-in person's own row.

export async function onboardingStep(from: string, how: "save" | "skip" | "back", form: FormData): Promise<{ error?: StepError }> {
  const s = await requireVerified();
  const error = await advance(s.user.id, from, how === "skip" || how === "back" ? how : "save", {
    yourName: text(form, "yourName"),
    salonName: text(form, "salonName"),
    branchName: text(form, "branchName"),
    phone: text(form, "phone"),
    week: WEEKDAYS.map((weekday) => ({
      weekday,
      enabled: checked(form, `on-${weekday}`),
      open: text(form, `from-${weekday}`),
      close: text(form, `to-${weekday}`),
    })),
    templates: form.getAll("template").map(String),
  });
  if (error) return { error };
  revalidatePath("/", "layout");
  return {};
}

export async function finishOnboarding(): Promise<{ error?: StepError }> {
  const s = await requireVerified();
  if (!(await completeOnboarding(s.user.id))) return { error: "invalid" };
  revalidatePath("/", "layout");
  return {};
}

export async function finishTour() {
  const s = await requireVerified();
  await completeTour(s.user.id);
}
