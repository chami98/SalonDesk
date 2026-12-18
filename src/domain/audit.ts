import type { TenantContext, Tx } from "@/db";

export async function audit(
  tx: Tx,
  ctx: TenantContext,
  action: string,
  entity: string,
  entityId: string,
  data?: Record<string, string | number | boolean | null | string[]>,
  branchId?: string,
) {
  // createMany does not read the row back, so branch-limited users can write entries.
  await tx.auditLog.createMany({
    data: { tenantId: ctx.tenantId, actorUserId: ctx.userId, action, entity, entityId, data, branchId },
  });
}
