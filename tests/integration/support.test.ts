import { describe, expect, it } from "vitest";
import { db } from "@/db";
import { adminOverview, answerTicket, grantPlan, salonDetail } from "@/domain/admin";
import { myTickets, openTicket } from "@/domain/support";
import { addDays, colomboDate } from "@/lib/time";
import { newSalon } from "./helpers";

describe("platform support", () => {
  it("carries a request to the platform and the reply back, to that salon only", async () => {
    const salon = await newSalon("Help");
    const other = await newSalon("Quiet");
    const admin = { userId: salon.user.id };
    await openTicket(salon, { subject: "Printer", body: "It will not connect" });
    const ticket = (await adminOverview()).tickets.find((t) => t.tenant_id === salon.ctx.tenantId)!;
    await expect(answerTicket(admin, other.ctx.tenantId, ticket.id, "x", true)).rejects.toThrow("notFound");
    await answerTicket(admin, salon.ctx.tenantId, ticket.id, "Turn Bluetooth on", true);
    expect(await myTickets(salon)).toMatchObject([{ reply: "Turn Bluetooth on" }]);
    expect(await myTickets(other)).toEqual([]);

    const until = addDays(colomboDate(), 90);
    await grantPlan(admin, salon.ctx.tenantId, { planId: "pro", paidUntil: until, reason: "Paid in cash" });
    expect((await salonDetail(admin, salon.ctx.tenantId))?.current).toMatchObject({ planId: "pro", state: "active", until });
    const logged = await db.forContext(salon.ctx, (tx) => tx.auditLog.count({ where: { action: "subscription.granted" } }));
    expect(logged).toBe(1);
  });
});
