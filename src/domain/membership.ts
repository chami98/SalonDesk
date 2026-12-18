import { db, type TenantContext } from "@/db";
import type { Role } from "@/generated/prisma/enums";

export type Workspace = {
  ctx: TenantContext;
  role: Role;
  salonName: string;
};

/** The user's active salon and the branches they may see. */
export async function findWorkspace(userId: string): Promise<Workspace | null> {
  const m = await db.forUser(userId, (tx) =>
    tx.membership.findFirst({
      where: { userId, active: true },
      orderBy: { createdAt: "asc" },
      include: { tenant: true, branches: true },
    }),
  );
  if (!m) return null;
  return {
    ctx: {
      userId,
      tenantId: m.tenantId,
      branchIds: m.role === "OWNER" ? "*" : m.branches.map((b) => b.branchId),
    },
    role: m.role,
    salonName: m.tenant.name,
  };
}
