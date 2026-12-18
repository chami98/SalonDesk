import { describe, expect, it } from "vitest";
import { db, identityDb } from "@/db";
import { decidePayment, deleteSalon, isPlatformAdmin } from "@/domain/admin";
import { createBranch } from "@/domain/branches";
import { entitlements } from "@/domain/entitlements";
import { previewCampaign, sendCampaign } from "@/domain/messaging";
import { eraseCustomer, exportCustomer, exportSalon, toJson } from "@/domain/privacy";
import { overview, renewalReminders, requestSalonDeletion, uploadSlip } from "@/domain/subscriptions";
import { addDays, colomboDate } from "@/lib/time";
import { uuidv7 } from "@/lib/uuid";
import { newSalon, newUser } from "./helpers";

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
const current = (s: Awaited<ReturnType<typeof newSalon>>, today?: string) => db.forContext(s.ctx, (tx) => entitlements(tx, s.ctx.tenantId, today));

describe("plans", () => {
  it("trial, then a small expired set, then a paid plan after approval", async () => {
    const salon = await newSalon("Planned");
    expect((await current(salon)).state).toBe("trial");
    const later = addDays(colomboDate(), 40);
    expect(await current(salon, later)).toMatchObject({ state: "expired", maxBranches: 0, features: [] });

    const admin = { userId: (await newUser()).id };
    const id = await uploadSlip(salon, { planId: "starter", months: 2 }, png);
    await decidePayment(admin, salon.ctx.tenantId, id, true);
    await decidePayment(admin, salon.ctx.tenantId, id, true); // twice changes nothing
    const after = await current(salon);
    expect(after).toMatchObject({ state: "active", planId: "starter", maxBranches: 1 });
    expect(after.until > addDays(colomboDate(), 55)).toBe(true);
    expect(after.until < addDays(colomboDate(), 66)).toBe(true);

    const amount = (await overview(salon)).payments[0]!.amountCents;
    expect(amount).toBe((await identityDb.plan.findUniqueOrThrow({ where: { id: "starter" } })).priceCents * 2n);

    // The starter plan has one branch and no marketing.
    await expect(createBranch(salon, { name: "Second", city: "", address: "", phone: "", mapUrl: "" })).rejects.toThrow("plan");
    await previewCampaign(salon, { audience: "all", body: "Hello there" });
    await expect(sendCampaign(salon, { audience: "all", body: "Hello there" })).rejects.toThrow("plan");
  });

  it("reminds the owner once before the trial ends", async () => {
    const salon = await newSalon("Ending");
    const phone = `+9470${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
    await identityDb.user.update({ where: { id: salon.user.id }, data: { phoneNumber: phone } });
    const near = addDays(colomboDate(), 25);
    await renewalReminders(near);
    await renewalReminders(near);
    expect(await identityDb.devMessage.count({ where: { recipient: phone } })).toBe(1);
  });

  it("names platform admins only by verified email", () => {
    process.env.PLATFORM_ADMIN_EMAILS = "boss@example.com";
    expect(isPlatformAdmin({ email: "Boss@example.com", emailVerified: true })).toBe(true);
    expect(isPlatformAdmin({ email: "boss@example.com", emailVerified: false })).toBe(false);
    expect(isPlatformAdmin({ email: "x@example.com", emailVerified: true })).toBe(false);
  });
});

describe("data rights", () => {
  it("exports and erases one person, and deletes a salon only when asked", async () => {
    const salon = await newSalon("Private");
    const id = uuidv7();
    await db.forContext(salon.ctx, (tx) =>
      tx.customer.create({ data: { id, tenantId: salon.ctx.tenantId, name: "Amara", phone: "+94712223344", notes: "allergic", consentAt: new Date() } }),
    );
    expect(toJson(await exportCustomer(salon, id))).toContain("Amara");
    await expect(eraseCustomer({ ...salon, role: "MANAGER" }, id)).rejects.toThrow("forbidden");
    await eraseCustomer(salon, id);
    const left = toJson(await exportSalon(salon));
    for (const secret of ["Amara", "+94712223344", "allergic"]) expect(left).not.toContain(secret);

    const admin = { userId: (await newUser()).id };
    await expect(deleteSalon(admin, salon.ctx.tenantId)).rejects.toThrow("forbidden");
    await expect(requestSalonDeletion(salon, "wrong name", true)).rejects.toThrow("invalid");
    await requestSalonDeletion(salon, "Private", true);
    await deleteSalon(admin, salon.ctx.tenantId);
    expect(await db.forContext(salon.ctx, (tx) => tx.tenant.findMany())).toEqual([]);
  });
});
