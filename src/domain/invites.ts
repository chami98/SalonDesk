import { db } from "@/db";
import type { Role } from "@/generated/prisma/enums";

export type Invite = { staffId: string; salonName: string; role: Role };

/** Invitations sent to the user's own verified phone or email. */
export function pendingInvites(userId: string): Promise<Invite[]> {
  return db.forUser(userId, (tx) =>
    tx.$queryRaw<Invite[]>`SELECT staff_id AS "staffId", salon_name AS "salonName", role::text AS role FROM pending_invites()`,
  );
}

export async function acceptInvite(userId: string, staffId: string): Promise<boolean> {
  const rows = await db.forUser(userId, (tx) =>
    tx.$queryRaw<{ tenant: string | null }[]>`SELECT accept_invite(${staffId}::uuid)::text AS tenant`,
  );
  return Boolean(rows[0]?.tenant);
}
