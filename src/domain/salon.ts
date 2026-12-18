import { randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "@/db";
import { isUniqueViolation } from "./errors";
import { addDefaultHours, assignBranches } from "./schedule";

export const createSalonInput = z.object({
  yourName: z.string().trim().min(1).max(80),
  salonName: z.string().trim().min(2).max(80),
  branchName: z.string().trim().min(2).max(80),
});

/** Public pages live at /{slug}, so a salon cannot take one of the app's own paths. */
const RESERVED_SLUGS = new Set(
  "admin api b bill book calendar customers dev more setup sign-in sign-up today unsubscribe verify-2fa welcome poster media attention bills cash-up reports marketing subscription manifest u admin privacy export deposits events money expenses stock loyalty queue tv feedback r.webmanifest sw.js icon".split(" "),
);

export function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  if (!slug) return "salon";
  return RESERVED_SLUGS.has(slug) ? `${slug}-salon` : slug;
}

/** Creates the tenant, first branch and owner membership. One salon per new user. */
export async function createSalon(userId: string, input: z.input<typeof createSalonInput>) {
  const { yourName, salonName, branchName } = createSalonInput.parse(input);
  const base = slugify(salonName);

  for (let attempt = 0; attempt < 5; attempt++) {
    const tenantId = randomUUID();
    const slug = attempt === 0 ? base : `${base}-${randomBytes(2).toString("hex")}`;
    try {
      return await db.forContext({ userId, tenantId, branchIds: "*" }, async (tx) => {
        // Serialises double submits, so one user cannot create two salons at once.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${userId}, 0))`;
        const existing = await tx.membership.findFirst({ where: { userId } });
        if (existing) return existing.tenantId;
        await tx.user.update({ where: { id: userId }, data: { name: yourName } });
        await tx.tenant.create({ data: { id: tenantId, name: salonName, slug } });
        const branch = await tx.branch.create({ data: { tenantId, name: branchName } });
        const membership = await tx.membership.create({ data: { tenantId, userId, role: "OWNER" } });
        const owner = await tx.staffProfile.create({
          data: { tenantId, name: yourName, role: "OWNER", membershipId: membership.id },
        });
        await addDefaultHours(tx, tenantId, branch.id);
        await assignBranches(tx, tenantId, owner.id, [branch.id]);
        await tx.auditLog.create({
          data: {
            tenantId,
            branchId: branch.id,
            actorUserId: userId,
            action: "salon.created",
            entity: "Membership",
            entityId: membership.id,
            data: { role: "OWNER" },
          },
        });
        return tenantId;
      });
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
    }
  }
  throw new Error("Could not find a free salon address");
}
