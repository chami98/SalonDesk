import { describe, expect, it } from "vitest";
import { db } from "@/db";
import { cashTaken } from "@/domain/billing";
import { runOp } from "@/domain/ops";
import { applyTemplate } from "@/domain/catalog";
import { addLine, addPackage, createEvent, getEvent, markPaid, setEventStatus, suggestSchedule } from "@/domain/events";
import { report } from "@/domain/reports";
import { snapshot } from "@/domain/snapshot";
import { parseRange } from "@/lib/range";
import { addDays, atMinutes, colomboDate } from "@/lib/time";
import { uuidv7 } from "@/lib/uuid";
import { newSalon } from "./helpers";

describe("weddings", () => {
  it("quotes, confirms, holds staff time, and takes money in stages", async () => {
    const salon = await newSalon("Bridal");
    await applyTemplate(salon, "gents");
    const { branch, staff, service } = await db.forContext(salon.ctx, async (tx) => ({
      branch: await tx.branch.findFirstOrThrow(),
      staff: await tx.staffProfile.findFirstOrThrow(),
      service: await tx.service.findFirstOrThrow({ where: { nameEn: "Gents haircut" } }),
    }));
    const date = addDays(colomboDate(), 30);
    await addPackage(salon, { kind: "BRIDE", name: "Gold bride", includes: "Makeup\nSaree draping", priceCents: 50_000_00, durationMin: 180 });
    const pack = await db.forContext(salon.ctx, (tx) => tx.eventPackage.findFirstOrThrow());
    const id = await createEvent(salon, { branchId: branch.id, kind: "BRIDE", date, customerName: "Ishara", phone: "0770001234", venue: "Kandy hotel" }, "Terms");

    const line = { description: "", qty: 1, unitCents: null, staffId: staff.id, date, durationMin: null, atVenue: true };
    await addLine(salon, id, { ...line, person: "Bride", packageId: pack.id, startMin: 6 * 60 });
    await addLine(salon, id, { ...line, person: "Bridesmaids", packageId: null, description: "Draping", qty: 3, unitCents: 3_000_00, startMin: 8 * 60, durationMin: 60 });
    expect((await getEvent(salon, id))!.totals).toMatchObject({ total: 59_000_00, balance: 59_000_00 });

    // A quotation holds nobody; confirming does.
    const book = () =>
      runOp(salon, {
        opId: uuidv7(), type: "booking.create",
        payload: { id: uuidv7(), branchId: branch.id, startsAt: atMinutes(date, 7 * 60).toISOString(), walkIn: false, items: [{ serviceId: service.id, staffId: staff.id }] },
      });
    await setEventStatus(salon, id, "CONFIRMED");
    expect(await book()).toMatchObject({ ok: false, error: "clash" });
    expect((await snapshot(salon)).dayNotes.some((n) => n.date === date && n.text.includes("Bride"))).toBe(true);

    await suggestSchedule(salon, id, { advance: "Advance", balance: "Balance" });
    const [advance, balance] = (await getEvent(salon, id))!.payments;
    expect(Number(advance!.amountCents) + Number(balance!.amountCents)).toBe(59_000_00);
    await markPaid(salon, id, advance!.id, "CASH");
    await expect(markPaid(salon, id, advance!.id, "CASH")).rejects.toThrow("invalid");
    expect((await report(salon, parseRange({}))).collected).toBe(29_500_00);
    expect(await db.forContext(salon.ctx, (tx) => cashTaken(tx, branch.id, colomboDate()))).toBe(2_950_000n);

    await expect(setEventStatus({ ...salon, role: "RECEPTIONIST" }, id, "CANCELLED")).rejects.toThrow("forbidden");
    await setEventStatus(salon, id, "CANCELLED");
    expect(await book()).toMatchObject({ ok: true });
  });
});
