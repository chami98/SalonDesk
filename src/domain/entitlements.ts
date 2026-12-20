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

/** Trial, paid or ended, and the last day of it. Dates are "YYYY-MM-DD". */
export function planState(salon: { paidUntil: string | null; trialEndsAt: string | null; createdAt: Date }, today = colomboDate()) {
  const { paidUntil } = salon;
  if (paidUntil && addDays(paidUntil, GRACE_DAYS) >= today) return { state: "active" as const, until: paidUntil };
  const trialEnd = salon.trialEndsAt ?? addDays(colomboDate(salon.createdAt), trialDays());
  if (!paidUntil && trialEnd >= today) return { state: "trial" as const, until: trialEnd };
  return { state: "expired" as const, until: paidUntil ?? trialEnd };
}

/**
 * What a salon may do today. An expired salon keeps billing and its calendar:
 * only growth (new branches and staff), marketing and export stop.
 */
export async function entitlements(tx: Tx, tenantId: string, today = colomboDate()): Promise<Entitlements> {
  const sub = await tx.subscription.findUnique({ where: { tenantId } });
  const plans = await tx.plan.findMany({ orderBy: { sortOrder: "asc" } });
  const top = plans.at(-1)!;
  const limits = (p: typeof top) => ({ planId: p.id, maxBranches: p.maxBranches, maxStaff: p.maxStaff, smsCap: p.smsCap, features: p.features });

  const { state, until } = planState({
    paidUntil: sub?.paidUntil ? date(sub.paidUntil) : null,
    trialEndsAt: sub?.trialEndsAt ? date(sub.trialEndsAt) : null,
    createdAt: sub?.trialEndsAt ? new Date(0) : (await tx.tenant.findUniqueOrThrow({ where: { id: tenantId } })).createdAt,
  }, today);
  if (state === "active") return { state, until, ...limits(plans.find((p) => p.id === sub!.planId) ?? plans[0]!) };
  if (state === "trial") return { state, until, ...limits(top) };
  return { state, until, planId: sub?.planId ?? plans[0]!.id, maxBranches: 0, maxStaff: 0, smsCap: 0, features: [] };
}

export async function requireFeature(tx: Tx, tenantId: string, feature: Feature) {
  if (!(await entitlements(tx, tenantId)).features.includes(feature)) throw new DomainError("plan");
}

export async function requireRoom(tx: Tx, tenantId: string, kind: "branch" | "staff") {
  const e = await entitlements(tx, tenantId);
  const count = kind === "branch" ? await tx.branch.count({ where: { active: true } }) : await tx.staffProfile.count({ where: { active: true } });
  if (count >= (kind === "branch" ? e.maxBranches : e.maxStaff)) throw new DomainError("plan");
}
