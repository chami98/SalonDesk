import "dotenv/config";
import { db, identityDb } from "@/db";
import { createSalon } from "@/domain/salon";
import { findWorkspace } from "@/domain/membership";
import type { Role } from "@/generated/prisma/enums";

async function user(by: { email: string } | { phone: string }, name: string) {
  const email = "email" in by ? by.email : `${by.phone.slice(1)}@phone.invalid`;
  const phone = "phone" in by ? { phoneNumber: by.phone, phoneNumberVerified: true } : {};
  return identityDb.user.upsert({
    where: { email },
    update: {},
    create: { email, name, emailVerified: "email" in by, ...phone },
  });
}

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Seed data is for development only");

  const owner = await user({ email: "owner@example.com" }, "Nimali Perera");
  await createSalon(owner.id, { yourName: owner.name, salonName: "Salon Araliya", branchName: "Kandy" });
  const workspace = await findWorkspace(owner.id);
  if (!workspace) throw new Error("Seed salon missing");
  const { ctx } = workspace;

  const staff: [Role, string, string][] = [
    ["MANAGER", "+94770000002", "Ruwan Silva"],
    ["RECEPTIONIST", "+94770000003", "Fathima Rizna"],
    ["STYLIST", "+94770000004", "Kavitha Raj"],
  ];
  const second = await db.forContext(ctx, async (tx) => {
    const existing = await tx.branch.findFirst({ where: { name: "Peradeniya" } });
    return existing ?? tx.branch.create({ data: { tenantId: ctx.tenantId, name: "Peradeniya" } });
  });
  const first = await db.forContext(ctx, (tx) => tx.branch.findFirstOrThrow({ where: { name: "Kandy" } }));

  for (const [role, phone, name] of staff) {
    const u = await user({ phone }, name);
    await db.forContext(ctx, async (tx) => {
      const m = await tx.membership.upsert({
        where: { tenantId_userId: { tenantId: ctx.tenantId, userId: u.id } },
        update: {},
        create: { tenantId: ctx.tenantId, userId: u.id, role },
      });
      const branchId = role === "STYLIST" ? second.id : first.id;
      await tx.membershipBranch.upsert({
        where: { membershipId_branchId: { membershipId: m.id, branchId } },
        update: {},
        create: { tenantId: ctx.tenantId, membershipId: m.id, branchId },
      });
    });
  }

  const other = await user({ email: "other@example.com" }, "Second Owner");
  await createSalon(other.id, { yourName: other.name, salonName: "Gents Corner", branchName: "Galle" });

  console.log("Seeded. Sign in with owner@example.com, 0770000002/3/4, or other@example.com.");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
