import type { Tx } from "@/db";
import { addDays, colomboDate } from "@/lib/time";
import { DomainError } from "./errors";

export const FEATURES = ["marketing", "export"] as const;
export type Feature = (typeof FEATURES)[number];

export const trialDays = () => Number(process.env.TRIAL_DAYS || 30);
/** A late payment does not switch anything off for this long. */
export const GRACE_DAYS = 7;

const date = (d: Date) => d.toISOString().slice(0, 10);

export type Entitlements = {
  state: "trial" | "active" | "expired";
  /** Last day of the trial or of the paid period. */
  until: string;
  planId: string;
  maxBranches: number;
  maxStaff: number;
  smsCap: number;
  features: string[];
};

/**
 * What a salon may do today. An expired salon keeps billing and its calendar:
 * only growth (new branches and staff), marketing and export stop.
 */
export async function entitlements(tx: Tx, tenantId: string, today = colomboDate()): Promise<Entitlements> {
  const sub = await tx.subscription.findUnique({ where: { tenantId } });
  const plans = await tx.plan.findMany({ orderBy: { sortOrder: "asc" } });
  const top = plans.at(-1)!;
  const limits = (p: typeof top) => ({ planId: p.id, maxBranches: p.maxBranches, maxStaff: p.maxStaff, smsCap: p.smsCap, features: p.features });

  const paidUntil = sub?.paidUntil ? date(sub.paidUntil) : null;
  if (paidUntil && addDays(paidUntil, GRACE_DAYS) >= today) {
    return { state: "active", until: paidUntil, ...limits(plans.find((p) => p.id === sub!.planId) ?? plans[0]!) };
  }
  const created = sub?.trialEndsAt
    ? date(sub.trialEndsAt)
    : addDays(colomboDate((await tx.tenant.findUniqueOrThrow({ where: { id: tenantId } })).createdAt), trialDays());
  if (!paidUntil && created >= today) return { state: "trial", until: created, ...limits(top) };
  return { state: "expired", until: paidUntil ?? created, planId: sub?.planId ?? plans[0]!.id, maxBranches: 0, maxStaff: 0, smsCap: 0, features: [] };
}

export async function requireFeature(tx: Tx, tenantId: string, feature: Feature) {
  if (!(await entitlements(tx, tenantId)).features.includes(feature)) throw new DomainError("plan");
}

export async function requireRoom(tx: Tx, tenantId: string, kind: "branch" | "staff") {
  const e = await entitlements(tx, tenantId);
  const count = kind === "branch" ? await tx.branch.count({ where: { active: true } }) : await tx.staffProfile.count({ where: { active: true } });
  if (count >= (kind === "branch" ? e.maxBranches : e.maxStaff)) throw new DomainError("plan");
}
