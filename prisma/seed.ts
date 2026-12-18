import "dotenv/config";
import { db, identityDb } from "@/db";
import { applyTemplate } from "@/domain/catalog";
import { runOp } from "@/domain/ops";
import { createSalon } from "@/domain/salon";
import { assignBranches } from "@/domain/schedule";
import { addDays, atMinutes, colomboDate } from "@/lib/time";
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

/** A service list, two customers, two bills and a booking. Safe to run again. */
async function demoData(actor: NonNullable<Awaited<ReturnType<typeof findWorkspace>>>, branchId: string) {
  const { ctx } = actor;
  if (!(await db.forContext(ctx, (tx) => tx.service.count()))) await applyTemplate(actor, "unisex");
  const service = await db.forContext(ctx, (tx) => tx.service.findFirstOrThrow({ orderBy: { nameEn: "asc" } }));
  const customers = [
    { id: "0199a000-0000-7000-8000-000000000001", name: "Kamal Fernando", phone: "0771112222", consent: true },
    { id: "0199a000-0000-7000-8000-000000000002", name: "Dilani Jayasuriya", phone: "0712223333", consent: false },
  ];
  for (const [i, customer] of customers.entries()) {
    const n = i + 1;
    const cents = Number(service.priceCents);
    await runOp(actor, {
      opId: `0199a000-0000-7000-8000-00000000010${n}`,
      type: "bill.create",
      payload: {
        id: `0199a000-0000-7000-8000-00000000020${n}`, branchId, number: `KAN-S-0000${n}`, createdAt: new Date().toISOString(),
        customer,
        lines: [{ kind: "service", refId: service.id, name: service.nameEn, staffId: null, qty: 1, unitCents: cents }],
        discount: null, taxes: [], taxInclusive: true, tipCents: 0,
        // The second customer owes half, to show credit.
        payments: [{ id: `0199a000-0000-7000-8000-00000000030${n}`, method: "CASH", amountCents: i ? Math.floor(cents / 2) : cents }],
      },
    });
  }
  await runOp(actor, {
    opId: "0199a000-0000-7000-8000-000000000103",
    type: "booking.create",
    payload: {
      id: "0199a000-0000-7000-8000-000000000401", branchId, customer: customers[0],
      startsAt: atMinutes(addDays(colomboDate(), 1), 11 * 60).toISOString(),
      items: [{ serviceId: service.id, staffId: (await db.forContext(ctx, (tx) => tx.staffProfile.findFirstOrThrow({ where: { role: "OWNER" } }))).id }],
    },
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
      const profile =
        (await tx.staffProfile.findFirst({ where: { membershipId: m.id } })) ??
        (await tx.staffProfile.create({ data: { tenantId: ctx.tenantId, membershipId: m.id, name, phone, role } }));
      await assignBranches(tx, ctx.tenantId, profile.id, [branchId]);
    });
  }

  await demoData(workspace, first.id);

  const other = await user({ email: "other@example.com" }, "Second Owner");
  await createSalon(other.id, { yourName: other.name, salonName: "Gents Corner", branchName: "Galle" });

  console.log("Seeded. Sign in with owner@example.com, 0770000002/3/4, or other@example.com.");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
