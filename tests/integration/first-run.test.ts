import { describe, expect, it } from "vitest";
import { db } from "@/db";
import { advance, completeOnboarding, completeTour, moveTo, onboardingOf, resumeAt } from "@/domain/first-run";
import { findWorkspace } from "@/domain/membership";
import { newSalon, newUser } from "./helpers";

const salon = { salonName: "Guide Salon", branchName: "Galle", phone: "" };

async function atSalonStep() {
  const user = await newUser();
  expect(await advance(user.id, "welcome", "save")).toBeUndefined();
  expect(await advance(user.id, "profile", "save", { yourName: "Kumari" })).toBeUndefined();
  return user;
}

describe("first-run guide", () => {
  it("saves each step, resumes there and finishes once", async () => {
    const user = await atSalonStep();
    expect((await onboardingOf(user.id))?.step).toBe("salon");

    expect(await advance(user.id, "salon", "save", salon)).toBeUndefined();
    const w = (await findWorkspace(user.id))!;
    expect(w.role).toBe("OWNER");
    expect((await onboardingOf(user.id))?.step).toBe("hours");

    expect(await advance(user.id, "hours", "skip")).toBeUndefined();
    expect(await advance(user.id, "services", "save", { templates: ["gents"] })).toBeUndefined();
    expect(await advance(user.id, "features", "save")).toBeUndefined();
    expect(await db.forContext(w.ctx, (tx) => tx.service.count())).toBeGreaterThan(0);

    expect(await completeOnboarding(user.id)).toBe(true);
    const done = (await onboardingOf(user.id))!;
    expect(done.completedAt).not.toBeNull();
    expect(done.tourDoneAt).toBeNull();
    await completeOnboarding(user.id);
    expect((await onboardingOf(user.id))!.completedAt).toEqual(done.completedAt);

    await completeTour(user.id);
    expect((await onboardingOf(user.id))!.tourDoneAt).not.toBeNull();
    // A stale tab cannot reopen it.
    await advance(user.id, "profile", "back");
    expect((await onboardingOf(user.id))!.step).toBe("done");
  });

  it("is harmless when a step is sent twice", async () => {
    const user = await atSalonStep();
    await Promise.all([advance(user.id, "salon", "save", salon), advance(user.id, "salon", "save", salon)]);
    expect(await db.forUser(user.id, (tx) => tx.membership.count({ where: { userId: user.id } }))).toBe(1);
    const w = (await findWorkspace(user.id))!;
    expect(await db.forContext(w.ctx, (tx) => tx.branch.count())).toBe(1);
    await advance(user.id, "services", "save", { templates: ["gents"] });
    const count = await db.forContext(w.ctx, (tx) => tx.service.count());
    await advance(user.id, "services", "save", { templates: ["gents"] });
    expect(await db.forContext(w.ctx, (tx) => tx.service.count())).toBe(count);
    expect((await onboardingOf(user.id))?.step).toBe("features");
  });

  it("checks what is typed before creating anything", async () => {
    const user = await atSalonStep();
    expect(await advance(user.id, "profile", "save", { yourName: "  " })).toBe("name");
    expect(await advance(user.id, "salon", "save", { ...salon, salonName: "A" })).toBe("salonName");
    expect(await advance(user.id, "salon", "save", { ...salon, branchName: "" })).toBe("branchName");
    expect(await advance(user.id, "salon", "save", { ...salon, phone: "123" })).toBe("phone");
    expect(await findWorkspace(user.id)).toBeNull();

    await advance(user.id, "salon", "save", salon);
    const closedBeforeOpen = [{ weekday: 1, enabled: true, open: "18:00", close: "09:00" }];
    expect(await advance(user.id, "hours", "save", { week: closedBeforeOpen })).toBe("hours");
    expect(await advance(user.id, "services", "save", { templates: [] })).toBe("pickServices");
  });

  it("cannot skip or jump past creating the salon", async () => {
    const user = await newUser();
    expect(await advance(user.id, "salon", "skip")).toBe("invalid");
    expect(await advance(user.id, "features", "save")).toBe("invalid");
    expect(await completeOnboarding(user.id)).toBe(false);
    expect(resumeAt("done", null)).toBe("salon");
    expect(resumeAt("nonsense", "OWNER")).toBe("welcome");
    expect(resumeAt("hours", "STYLIST")).toBe("welcome");
  });

  it("keeps each person's progress private, and leaves older accounts alone", async () => {
    const a = await atSalonStep();
    const b = await newUser();
    expect(await db.forUser(b.id, (tx) => tx.userOnboarding.findUnique({ where: { userId: a.id } }))).toBeNull();
    expect((await db.forUser(b.id, (tx) => tx.userOnboarding.updateMany({ where: { userId: a.id }, data: { step: "done" } }))).count).toBe(0);
    await expect(db.forUser(b.id, (tx) => tx.userOnboarding.create({ data: { userId: a.id } }))).rejects.toThrow();
    expect(await db.anonymous((tx) => tx.userOnboarding.count())).toBe(0);

    // A salon made before the guide existed has no row.
    const old = await newSalon("Older Salon");
    expect(await onboardingOf(old.user.id)).toBeNull();
  });

  it("gives invited staff the short guide", async () => {
    const owner = await newSalon("Team Salon");
    const user = await newUser();
    await moveTo(user.id, "profile", true);
    await db.forContext(owner.ctx, (tx) =>
      tx.membership.create({ data: { tenantId: owner.ctx.tenantId, userId: user.id, role: "STYLIST" } }),
    );
    expect(await advance(user.id, "salon", "save", salon)).toBe("invalid");
    expect(await advance(user.id, "profile", "save", { yourName: "Ruwan" })).toBeUndefined();
    expect((await onboardingOf(user.id))?.step).toBe("features");
    await advance(user.id, "features", "skip");
    expect(await completeOnboarding(user.id)).toBe(true);
    // Nothing about the salon changed.
    expect((await db.forContext(owner.ctx, (tx) => tx.tenant.findUniqueOrThrow({ where: { id: owner.ctx.tenantId } }))).name).toBe("Team Salon");
  });
});
