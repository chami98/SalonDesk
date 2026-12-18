import type { Tx } from "@/db";

/** A short, per-salon device code (A, B, … Z, AA) used in bill numbers. */
export async function deviceCode(tx: Tx, tenantId: string, deviceId: string): Promise<string> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${tenantId}, 2))`;
  let device = await tx.device.findUnique({ where: { id: deviceId } });
  if (!device) {
    const last = await tx.device.findFirst({ orderBy: { seq: "desc" } });
    device = await tx.device.create({ data: { id: deviceId, tenantId, seq: (last?.seq ?? 0) + 1 } });
  }
  let n = device.seq;
  let code = "";
  while (n > 0) {
    code = String.fromCharCode(65 + ((n - 1) % 26)) + code;
    n = Math.floor((n - 1) / 26);
  }
  return code;
}
