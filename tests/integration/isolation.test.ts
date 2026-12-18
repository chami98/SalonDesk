import { beforeAll, describe, expect, it } from "vitest";
import { db, type TenantContext } from "@/db";
import { prisma } from "@/db/client";
import { findWorkspace } from "@/domain/membership";
import { createSalon } from "@/domain/salon";
import { newSalon, newUser } from "./helpers";

let a: Awaited<ReturnType<typeof newSalon>>;
let b: Awaited<ReturnType<typeof newSalon>>;
let aMain: string;
let aSecond: string;
let bMain: string;
let manager: TenantContext;

beforeAll(async () => {
  a = await newSalon("Alpha");
  b = await newSalon("Beta");
  aMain = (await db.forContext(a.ctx, (tx) => tx.branch.findFirstOrThrow())).id;
  bMain = (await db.forContext(b.ctx, (tx) => tx.branch.findFirstOrThrow())).id;
  aSecond = (await db.forContext(a.ctx, (tx) => tx.branch.create({ data: { tenantId: a.ctx.tenantId, name: "Two" } }))).id;

  const user = await newUser();
  await db.forContext(a.ctx, async (tx) => {
    const m = await tx.membership.create({ data: { tenantId: a.ctx.tenantId, userId: user.id, role: "MANAGER" } });
    await tx.membershipBranch.create({ data: { tenantId: a.ctx.tenantId, membershipId: m.id, branchId: aMain } });
  });
  const workspace = await findWorkspace(user.id);
  if (!workspace) throw new Error("manager has no workspace");
  manager = workspace.ctx;
});

describe("tenant isolation", () => {
  it("shows a salon only its own rows", async () => {
    const seen = await db.forContext(a.ctx, async (tx) => ({
      tenants: (await tx.tenant.findMany()).map((t) => t.id),
      branches: (await tx.branch.findMany()).map((r) => r.tenantId),
      memberships: (await tx.membership.findMany()).map((r) => r.tenantId),
      audit: (await tx.auditLog.findMany()).map((r) => r.tenantId),
    }));
    for (const ids of Object.values(seen)) {
      expect(ids.length).toBeGreaterThan(0);
      expect(new Set(ids)).toEqual(new Set([a.ctx.tenantId]));
    }
  });

  it("cannot read, change or delete another salon's rows by id", async () => {
    await db.forContext(a.ctx, async (tx) => {
      expect(await tx.branch.findUnique({ where: { id: bMain } })).toBeNull();
      expect((await tx.branch.updateMany({ where: { id: bMain }, data: { name: "stolen" } })).count).toBe(0);
      expect((await tx.branch.deleteMany({ where: { id: bMain } })).count).toBe(0);
    });
  });

  it("cannot insert into another salon", async () => {
    await expect(
      db.forContext(a.ctx, (tx) => tx.branch.create({ data: { tenantId: b.ctx.tenantId, name: "planted" } })),
    ).rejects.toThrow();
  });

  it("cannot move its own row into another salon", async () => {
    await expect(
      db.forContext(a.ctx, (tx) => tx.branch.update({ where: { id: aMain }, data: { tenantId: b.ctx.tenantId } })),
    ).rejects.toThrow();
  });

  it("cannot link rows across salons", async () => {
    await expect(
      db.forContext(a.ctx, async (tx) => {
        const m = await tx.membership.findFirstOrThrow({ where: { userId: a.user.id } });
        await tx.membershipBranch.create({ data: { tenantId: a.ctx.tenantId, membershipId: m.id, branchId: bMain } });
      }),
    ).rejects.toThrow();
  });

  it("sees nothing without a context, including right after a scoped call", async () => {
    await db.forContext(a.ctx, (tx) => tx.branch.count());
    expect(await prisma.tenant.count()).toBe(0);
    expect(await prisma.branch.count()).toBe(0);
    expect(await prisma.membership.count()).toBe(0);
    expect(await prisma.auditLog.count()).toBe(0);
  });
});

describe("branch isolation", () => {
  it("limits a manager to assigned branches", async () => {
    const ids = await db.forContext(manager, async (tx) => (await tx.branch.findMany()).map((r) => r.id));
    expect(ids).toEqual([aMain]);
  });

  it("cannot touch or create other branches", async () => {
    await db.forContext(manager, async (tx) => {
      expect((await tx.branch.updateMany({ where: { id: aSecond }, data: { name: "x" } })).count).toBe(0);
    });
    await expect(
      db.forContext(manager, (tx) => tx.branch.create({ data: { tenantId: a.ctx.tenantId, name: "new" } })),
    ).rejects.toThrow();
  });

  it("gives a member with no branches no branches", async () => {
    const count = await db.forContext({ ...manager, branchIds: [] }, (tx) => tx.branch.count());
    expect(count).toBe(0);
  });
});

it("keeps the audit log append-only", async () => {
  await expect(db.forContext(a.ctx, (tx) => tx.auditLog.deleteMany())).rejects.toThrow();
  await expect(db.forContext(a.ctx, (tx) => tx.auditLog.updateMany({ data: { action: "x" } }))).rejects.toThrow();
});

it("creates only one salon when the form is submitted twice", async () => {
  const user = await newUser();
  const input = { yourName: "O", salonName: "Double", branchName: "Main" };
  const [x, y] = await Promise.all([createSalon(user.id, input), createSalon(user.id, input)]);
  expect(x).toBe(y);
});

it("has row-level security on every tenant table", async () => {
  const unprotected = await prisma.$queryRaw<{ name: string }[]>`
    SELECT c.relname::text AS name FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
    WHERE c.relkind = 'r'
      AND (c.relname = 'Tenant' OR EXISTS (
        SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'tenantId' AND NOT a.attisdropped))
      AND (NOT c.relrowsecurity OR NOT EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid))`;
  expect(unprotected).toEqual([]);
});

it("connects as a role that cannot bypass it", async () => {
  const [role] = await prisma.$queryRaw<{ super: boolean; bypass: boolean; owns: bigint }[]>`
    SELECT rolsuper AS super, rolbypassrls AS bypass,
      (SELECT count(*) FROM pg_tables WHERE schemaname = 'public' AND tableowner = current_user) AS owns
    FROM pg_roles WHERE rolname = current_user`;
  expect(role).toEqual({ super: false, bypass: false, owns: 0n });
});

it("ties every id that points at another tenant row to the same salon", async () => {
  // A foreign key between tenant tables must include tenantId.
  const loose = await prisma.$queryRaw<{ name: string }[]>`
    SELECT f.conname::text AS name FROM pg_constraint f
    JOIN pg_attribute child ON child.attrelid = f.conrelid AND child.attname = 'tenantId'
    JOIN pg_attribute parent ON parent.attrelid = f.confrelid AND parent.attname = 'tenantId'
    WHERE f.contype = 'f' AND NOT child.attnum = ANY (f.conkey)`;
  expect(loose).toEqual([]);
});
