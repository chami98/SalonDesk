import { db, type TenantContext } from "@/db";

export const steps = ["salon", "branch", "hours", "services", "staff", "qr"] as const;
export type Step = (typeof steps)[number];

export async function progress(ctx: TenantContext): Promise<Record<Step, boolean>> {
  return db.forContext(ctx, async (tx) => {
    const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: ctx.tenantId } });
    return {
      salon: Boolean(tenant.phone),
      branch: (await tx.branch.count({ where: { address: { not: null } } })) > 0,
      hours: (await tx.branchHours.count()) > 0,
      services: (await tx.service.count({ where: { hidden: false } })) > 0,
      staff: (await tx.staffProfile.count({ where: { active: true, bookable: true } })) > 0,
      qr: Boolean(tenant.qrSharedAt),
    };
  });
}
