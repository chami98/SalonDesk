import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "./client";

export type TenantContext = {
  userId: string;
  tenantId: string;
  /** "*" means every branch of the tenant (owners). */
  branchIds: "*" | string[];
};

export type Tx = Prisma.TransactionClient;

async function scoped<T>(
  settings: { userId?: string; tenantId?: string; branchIds?: string },
  work: (tx: Tx) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    // Transaction-local, so a pooled connection never keeps another request's scope.
    await tx.$executeRaw`SELECT
      set_config('app.user_id', ${settings.userId ?? ""}, true),
      set_config('app.tenant_id', ${settings.tenantId ?? ""}, true),
      set_config('app.branch_ids', ${settings.branchIds ?? ""}, true)`;
    return work(tx);
  });
}

export const db = {
  /** No scope at all: row-level security hides every tenant row. */
  anonymous<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
    return scoped({}, work);
  },
  /** All tenant data access goes through here; Postgres RLS enforces the scope. */
  forContext<T>(ctx: TenantContext, work: (tx: Tx) => Promise<T>): Promise<T> {
    const branchIds = ctx.branchIds === "*" ? "*" : ctx.branchIds.join(",");
    return scoped({ userId: ctx.userId, tenantId: ctx.tenantId, branchIds }, work);
  },
  /** Before a tenant is chosen: a user can read only their own memberships. */
  forUser<T>(userId: string, work: (tx: Tx) => Promise<T>): Promise<T> {
    return scoped({ userId }, work);
  },
};

/** Narrow cross-salon reads for the background sender (ids only). */
export const system = {
  dueMessages: () => prisma.$queryRaw<{ id: string; tenant_id: string }[]>`SELECT id, tenant_id FROM due_messages()`,
  reminderTenants: () => prisma.$queryRaw<{ tenant_id: string }[]>`SELECT tenant_id FROM reminder_tenants()`,
  followUpTenants: (today: string) =>
    prisma.$queryRaw<{ id: string; name: string; slug: string; owner_phone: string | null }[]>`
      SELECT id::text, name, slug, owner_phone FROM follow_up_tenants(${today}::date)`,
  tickets: () =>
    prisma.$queryRaw<{ id: string; tenant_id: string; salon: string; subject: string; body: string; reply: string | null; created_at: Date }[]>`
      SELECT id::text, tenant_id::text, salon, subject, body, reply, created_at FROM admin_tickets()`,
  recentPayments: () =>
    prisma.$queryRaw<{ id: string; salon: string; plan: string; months: number; amount: bigint; method: string; status: string; decided_at: Date | null }[]>`
      SELECT id::text, salon, plan, months, amount, method, status, decided_at FROM admin_recent_payments()`,
  salons: () =>
    prisma.$queryRaw<
      { id: string; name: string; slug: string; created_at: Date; plan: string | null; trial_ends: Date | null; paid_until: Date | null;
        delete_requested: Date | null; pending: bigint; owner_phone: string | null; reminded_for: Date | null }[]
    >`SELECT id::text, name, slug, created_at, plan, trial_ends, paid_until, delete_requested, pending, owner_phone, reminded_for FROM admin_salons()`,
  pendingPayments: () =>
    prisma.$queryRaw<
      { id: string; tenant_id: string; salon: string; plan: string; months: number; amount: bigint; method: string; created_at: Date }[]
    >`SELECT id::text, tenant_id::text, salon, plan, months, amount, method, created_at FROM admin_pending_payments()`,
  depositOwner: async (id: string) =>
    (await prisma.$queryRaw<{ t: string | null }[]>`SELECT deposit_owner(${id}::uuid)::text AS t`)[0]?.t ?? null,
  subPaymentOwner: async (id: string) =>
    (await prisma.$queryRaw<{ t: string | null }[]>`SELECT subpayment_owner(${id}::uuid)::text AS t`)[0]?.t ?? null,
  expiredDeposits: () =>
    prisma.$queryRaw<{ tenant_id: string; deposit_id: string }[]>`SELECT tenant_id::text, deposit_id::text FROM expired_deposits()`,
  optOut: (customerId: string) => prisma.$queryRaw<{ name: string | null }[]>`SELECT opt_out(${customerId}::uuid) AS name`,
};

/** Identity and system tables that hold no tenant data. RLS hides tenant rows here. */
export const identityDb = {
  user: prisma.user,
  session: prisma.session,
  userTotp: prisma.userTotp,
  phoneOtp: prisma.phoneOtp,
  devMessage: prisma.devMessage,
  plan: prisma.plan,
};

/** For the Better Auth adapter only. */
export const authAdapterClient = prisma;
