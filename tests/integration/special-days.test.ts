import { describe, expect, it } from "vitest";
import { db, identityDb } from "@/db";
import { applyTemplate } from "@/domain/catalog";
import { publicSlots } from "@/domain/public";
import { snapshot } from "@/domain/snapshot";
import { addClosure, addHoliday, addNekath, importHolidays, removeSpecialDay, setHolidayClosed } from "@/domain/special-days";
import { addDays, colomboDate, weekdayOf } from "@/lib/time";
import { newSalon } from "./helpers";

describe("holidays, closures and nekath times", () => {
  it("shape what can be booked online", async () => {
    const salon = await newSalon("Seasons");
    await applyTemplate(salon, "gents");
    const { slug, branch, service } = await db.forContext(salon.ctx, async (tx) => ({
      slug: (await tx.tenant.findUniqueOrThrow({ where: { id: salon.ctx.tenantId } })).slug,
      branch: await tx.branch.findFirstOrThrow(),
      service: await tx.service.findFirstOrThrow({ where: { nameEn: "Gents haircut" } }),
    }));
    let date = addDays(colomboDate(), 3);
    if (weekdayOf(date) === 0) date = addDays(date, 1);
    const slots = () => publicSlots(slug, { branchId: branch.id, date, serviceIds: [service.id], staffId: null }, "t");

    const usual = await slots();
    expect(usual.length).toBeGreaterThan(0);
    await addNekath(salon, { date, minutes: 6 * 60 + 15, label: "Haircut nekath" });
    expect((await slots())[0]).toBe(6 * 60 + 15);

    await addHoliday(salon, { date, name: "Test Poya", closed: false });
    expect((await slots()).length).toBeGreaterThan(0);
    const holiday = await db.forContext(salon.ctx, (tx) => tx.holiday.findFirstOrThrow({ where: { name: "Test Poya" } }));
    await setHolidayClosed(salon, holiday.id, true);
    expect(await slots()).toEqual([]);
    await removeSpecialDay(salon, "holiday", holiday.id);

    await addClosure(salon, { branchId: null, from: date, to: date, reason: "Painting" });
    expect(await slots()).toEqual([]);
    expect((await snapshot(salon)).dayNotes).toContainEqual({ date, branchId: null, text: "Painting", closed: true });
  });

  it("imports the starting list once and keeps managers to their branch", async () => {
    const salon = await newSalon("Import");
    expect(await importHolidays(salon)).toBeGreaterThan(20);
    expect(await importHolidays(salon)).toBe(0);
    const limited = { ...salon, role: "MANAGER" as const, ctx: { ...salon.ctx, branchIds: [] as string[] } };
    await expect(addClosure(limited, { branchId: null, from: "2027-01-01", to: "2027-01-02", reason: "x" })).rejects.toThrow("forbidden");
    await identityDb.devMessage.count();
  });
});
