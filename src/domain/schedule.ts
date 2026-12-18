import type { Tx } from "@/db";

export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0] as const; // Monday first
export const DEFAULT_OPEN = 9 * 60;
export const DEFAULT_CLOSE = 19 * 60;

export async function addDefaultHours(tx: Tx, tenantId: string, branchId: string) {
  await tx.branchHours.createMany({
    data: WEEKDAYS.map((weekday) => ({ tenantId, branchId, weekday, openMin: DEFAULT_OPEN, closeMin: DEFAULT_CLOSE })),
  });
}

/**
 * Sets a person's branches, within what the current user can see (row-level
 * security keeps other branches untouched). New assignments start with the
 * branch's opening hours as working days, where the person has no shift yet.
 */
export async function assignBranches(tx: Tx, tenantId: string, staffId: string, branchIds: string[]) {
  await tx.staffBranch.deleteMany({ where: { staffId, branchId: { notIn: branchIds } } });
  const current = await tx.staffBranch.findMany({ where: { staffId } });
  const added = branchIds.filter((id) => !current.some((c) => c.branchId === id));
  for (const branchId of added) {
    await tx.staffBranch.create({ data: { tenantId, staffId, branchId } });
    const hours = await tx.branchHours.findMany({ where: { branchId } });
    await tx.workingDay.createMany({
      data: hours.map((h) => ({ tenantId, staffId, branchId, weekday: h.weekday, startMin: h.openMin, endMin: h.closeMin })),
      skipDuplicates: true,
    });
  }
}
