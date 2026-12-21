import { z } from "zod";
import { db, identityDb } from "@/db";
import { templateKeys } from "@/config/service-templates";
import type { Role } from "@/generated/prisma/enums";
import { salonInput, setBranchHours, updateBranch, updateSalon, type Shift } from "./branches";
import { applyTemplate } from "./catalog";
import { DomainError, type ErrorCode } from "./errors";
import { findWorkspace, type Workspace } from "./membership";
import { createSalon, createSalonInput } from "./salon";

/** The first-run guide. Owners set the salon up; invited staff only meet the app. */
const ownerFlow = ["welcome", "profile", "salon", "hours", "services", "features", "done"] as const;
const staffFlow = ["welcome", "profile", "features", "done"] as const;
export type FlowStep = (typeof ownerFlow)[number];
export const skippable: readonly FlowStep[] = ["hours", "services", "features"];

export function flowFor(role: Role | null): readonly FlowStep[] {
  return !role || role === "OWNER" ? ownerFlow : staffFlow;
}

/** Where to resume. Without a salon, nothing after creating it can be shown. */
export function resumeAt(saved: string | undefined, role: Role | null): FlowStep {
  const flow = flowFor(role);
  const step = flow.find((s) => s === saved) ?? "welcome";
  return !role && flow.indexOf(step) > flow.indexOf("salon") ? "salon" : step;
}

// Every function takes the signed-in user's own id; row-level security backs that up.

export function onboardingOf(userId: string) {
  return db.forUser(userId, (tx) => tx.userOnboarding.findUnique({ where: { userId } }));
}

/** Saves the step. `reopen` is for someone who is starting with a new salon. */
export async function moveTo(userId: string, step: FlowStep, reopen = false) {
  await db.forUser(userId, (tx) =>
    tx.userOnboarding.upsert({
      where: { userId },
      create: { userId, step },
      update: { step, ...(reopen ? { completedAt: null } : {}) },
    }),
  );
}

export async function completeOnboarding(userId: string): Promise<boolean> {
  if (!(await findWorkspace(userId))) return false;
  await db.forUser(userId, (tx) =>
    tx.userOnboarding.updateMany({ where: { userId, completedAt: null }, data: { step: "done", completedAt: new Date() } }),
  );
  return true;
}

export async function completeTour(userId: string) {
  await db.forUser(userId, (tx) =>
    tx.userOnboarding.updateMany({ where: { userId, tourDoneAt: null }, data: { tourDoneAt: new Date() } }),
  );
}

export type Fields = { yourName?: string; salonName?: string; branchName?: string; phone?: string; week?: Shift[]; templates?: string[] };
export type StepError = ErrorCode | "name" | "salonName" | "branchName" | "phone" | "hours" | "pickServices";

const firstBranch = (w: Workspace) =>
  db.forContext(w.ctx, (tx) => tx.branch.findFirstOrThrow({ orderBy: { createdAt: "asc" } }));

async function saveName(userId: string, raw: string) {
  const name = createSalonInput.shape.yourName.safeParse(raw);
  if (!name.success) return "name" as const;
  await identityDb.user.update({ where: { id: userId }, data: { name: name.data } });
  const w = await findWorkspace(userId);
  if (w) await db.forContext(w.ctx, (tx) => tx.staffProfile.updateMany({ where: { membership: { userId } }, data: { name: name.data } }));
}

async function saveSalonStep(userId: string, f: Fields) {
  // Checked first, so a bad phone number does not leave a half-made salon.
  if (!createSalonInput.shape.salonName.safeParse(f.salonName).success) return "salonName" as const;
  if (!createSalonInput.shape.branchName.safeParse(f.branchName).success) return "branchName" as const;
  const salon = salonInput.safeParse({ name: f.salonName, phone: f.phone ?? "" });
  if (!salon.success) return "phone" as const;

  let w = await findWorkspace(userId);
  if (!w) {
    const user = await identityDb.user.findUniqueOrThrow({ where: { id: userId } });
    await moveTo(userId, "salon", true);
    await createSalon(userId, { yourName: user.name, salonName: f.salonName!, branchName: f.branchName! });
    w = await findWorkspace(userId);
    if (!w) throw new DomainError("notFound");
  }
  await updateSalon(w, { name: f.salonName!, phone: f.phone ?? "" });
  const b = await firstBranch(w);
  await updateBranch(w, b.id, {
    name: f.branchName!, city: b.city ?? "", address: b.address ?? "", phone: b.phone ?? "", mapUrl: b.mapUrl ?? "",
  });
}

async function saveServicesStep(w: Workspace, chosen: string[]) {
  const keys = templateKeys.filter((k) => chosen.includes(k));
  if (!keys.length && !(await db.forContext(w.ctx, (tx) => tx.service.count()))) return "pickServices" as const;
  // Applying a list twice adds nothing, so a repeated submit is harmless.
  for (const key of keys) await applyTemplate(w, key);
}

async function save(userId: string, step: FlowStep, fields: Fields, w: Workspace | null): Promise<StepError | undefined> {
  if (step === "profile") return saveName(userId, fields.yourName ?? "");
  if (step === "salon") return saveSalonStep(userId, fields);
  if (step === "hours" && w) {
    try {
      await setBranchHours(w, (await firstBranch(w)).id, fields.week ?? []);
    } catch (e) {
      if (e instanceof DomainError && e.code === "invalid") return "hours";
      throw e;
    }
  }
  if (step === "services" && w) return saveServicesStep(w, fields.templates ?? []);
}

/**
 * Saves a step and moves on. The target comes from the submitted step, not the
 * saved one, so sending the same step twice lands in the same place.
 */
export async function advance(
  userId: string,
  from: string,
  how: "save" | "skip" | "back",
  fields: Fields = {},
): Promise<StepError | undefined> {
  const w = await findWorkspace(userId);
  const row = await onboardingOf(userId);
  // A stale tab after finishing: nothing left to do.
  if (w && (!row || row.completedAt)) return;
  const flow = flowFor(w?.role ?? null);
  const step = z.enum(ownerFlow).parse(from);
  const at = flow.indexOf(step);
  if (at < 0 || (!w && at > flow.indexOf("salon"))) return "invalid";

  if (how === "back") return void (await moveTo(userId, flow[Math.max(at - 1, 0)]!));
  if (how === "skip" && !skippable.includes(step)) return "invalid";
  if (how === "save") {
    try {
      const error = await save(userId, step, fields, w);
      if (error) return error;
    } catch (e) {
      if (e instanceof DomainError) return e.code;
      throw e;
    }
  }
  // Creating the salon makes the person its owner, so the flow is unchanged.
  await moveTo(userId, flow[Math.min(at + 1, flow.length - 1)]!);
}
