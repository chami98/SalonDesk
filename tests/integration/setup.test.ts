import { randomInt, randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { db, identityDb } from "@/db";
import { createBranch, setBranchActive } from "@/domain/branches";
import { applyTemplate, moveService, saveService } from "@/domain/catalog";
import { acceptInvite, pendingInvites } from "@/domain/invites";
import { findWorkspace } from "@/domain/membership";
import { formatLkr, parseRupees } from "@/domain/money";
import { progress } from "@/domain/onboarding";
import { findPublicSalon } from "@/domain/public";
import { inviteStaff, saveStaff, setStaffActive, setWorkingDays } from "@/domain/staff";
import { newSalon } from "./helpers";

let salon: Awaited<ReturnType<typeof newSalon>>;
let other: Awaited<ReturnType<typeof newSalon>>;
let main: string;
let second: string;

beforeAll(async () => {
  salon = await newSalon("Gamma");
  other = await newSalon("Delta");
  main = (await db.forContext(salon.ctx, (tx) => tx.branch.findFirstOrThrow())).id;
  second = await createBranch(salon, { name: "Second", city: "", address: "", phone: "", mapUrl: "" });
});

const phone = () => `+9471${String(randomInt(0, 10_000_000)).padStart(7, "0")}`;
const staff = (over: object = {}) => ({
  name: "Kavi", contact: phone(), role: "STYLIST" as const, jobTitleId: "", bookable: true, branchIds: [main], ...over,
});
const verifiedUser = (contact: string, verified = true) =>
  identityDb.user.create({
    data: { name: "", email: `${randomUUID()}@phone.invalid`, phoneNumber: contact, phoneNumberVerified: verified },
  });

it("handles money without floats", () => {
  expect(parseRupees("1,500.5")).toBe(150050n);
  expect(parseRupees("0.07")).toBe(7n);
  for (const bad of ["-1", "1.234", "abc", ""]) expect(parseRupees(bad)).toBeNull();
  expect(formatLkr(3500000n)).toBe("Rs 35,000");
});

describe("services", () => {
  it("adds a template once, in three languages", async () => {
    expect(await applyTemplate(salon, "ladies")).toBeGreaterThan(5);
    expect(await applyTemplate(salon, "ladies")).toBe(0);
    const s = await db.forContext(salon.ctx, (tx) => tx.service.findFirstOrThrow({ where: { nameEn: "Facial" } }));
    expect(s.nameSi).toBeTruthy();
    expect(s.nameTa).toBeTruthy();
    expect((await progress(salon.ctx)).services).toBe(true);
  });

  it("audits price changes and reorders", async () => {
    const [a, b] = await db.forContext(salon.ctx, (tx) =>
      tx.service.findMany({ where: { category: { nameEn: "Hair" } }, orderBy: { sortOrder: "asc" } }),
    );
    if (!a || !b) throw new Error("no services");
    await saveService(salon, a.id, {
      categoryId: a.categoryId, nameEn: a.nameEn, nameSi: "", nameTa: "", durationMin: 45,
      processingMin: 0, finishMin: 0, bufferMin: 0, price: "1750", priceFrom: false,
    });
    const entry = await db.forContext(salon.ctx, (tx) =>
      tx.auditLog.findFirstOrThrow({ where: { action: "service.price_changed", entityId: a.id } }),
    );
    expect(entry.data).toMatchObject({ from: "150000", to: "175000" });
    await moveService(salon, b.id, "up");
    const first = await db.forContext(salon.ctx, (tx) =>
      tx.service.findFirstOrThrow({ where: { categoryId: a.categoryId }, orderBy: { sortOrder: "asc" } }),
    );
    expect(first.id).toBe(b.id);
  });

  it("are invisible to another salon", async () => {
    await db.forContext(other.ctx, async (tx) => {
      for (const n of [
        await tx.service.count(), await tx.serviceCategory.count(), await tx.leave.count(),
      ]) expect(n).toBe(0);
      expect((await tx.staffProfile.findMany()).every((s) => s.tenantId === other.ctx.tenantId)).toBe(true);
    });
  });
});

describe("invitations", () => {
  it("can be accepted only by the verified owner of that number", async () => {
    const contact = phone();
    const id = await saveStaff(salon, null, staff({ contact, role: "RECEPTIONIST" }));
    const invitee = await verifiedUser(contact);
    expect(await pendingInvites(invitee.id)).toEqual([]); // not invited yet
    await inviteStaff(salon, id, "Gamma");

    const stranger = await verifiedUser(phone());
    expect(await pendingInvites(stranger.id)).toEqual([]);
    expect(await acceptInvite(stranger.id, id)).toBe(false);

    expect(await pendingInvites(invitee.id)).toMatchObject([{ staffId: id, salonName: "Gamma" }]);
    expect(await acceptInvite(invitee.id, id)).toBe(true);
    const workspace = await findWorkspace(invitee.id);
    expect(workspace).toMatchObject({ role: "RECEPTIONIST", ctx: { tenantId: salon.ctx.tenantId, branchIds: [main] } });
    expect(await acceptInvite(invitee.id, id)).toBe(false);

    await setStaffActive(salon, id, false);
    expect(await findWorkspace(invitee.id)).toBeNull();
  });

  it("ignores an unverified number", async () => {
    const contact = phone();
    const id = await saveStaff(salon, null, staff({ contact }));
    await inviteStaff(salon, id, "Gamma");
    const user = await verifiedUser(contact, false);
    expect(await acceptInvite(user.id, id)).toBe(false);
  });
});

describe("manager limits", () => {
  it("cannot grant manager access, reach other branches or edit the owner", async () => {
    const manager = { role: "MANAGER" as const, ctx: { ...salon.ctx, branchIds: [main] } };
    await expect(saveStaff(manager, null, staff({ role: "MANAGER" }))).rejects.toThrow("forbidden");
    await expect(saveStaff(manager, null, staff({ role: "OWNER" }))).rejects.toThrow("forbidden");
    await expect(saveStaff(manager, null, staff({ branchIds: [second] }))).rejects.toThrow("forbidden");
    const elsewhere = await saveStaff(salon, null, staff({ branchIds: [second] }));
    await expect(saveStaff(manager, elsewhere, staff())).rejects.toThrow("notFound");
    const owner = await db.forContext(salon.ctx, (tx) => tx.staffProfile.findFirstOrThrow({ where: { role: "OWNER" } }));
    await expect(saveStaff(manager, owner.id, staff())).rejects.toThrow("forbidden");
    await expect(saveStaff(salon, owner.id, staff())).rejects.toThrow("forbidden");
    const own = await saveStaff(manager, null, staff());
    await expect(
      setWorkingDays(manager, own, [{ weekday: 1, open: "09:00", close: "17:00", enabled: true, branchId: second }]),
    ).rejects.toThrow("invalid");
  });
});

it("keeps one branch open", async () => {
  await setBranchActive(salon, second, false);
  await expect(setBranchActive(salon, main, false)).rejects.toThrow("invalid");
});

it("shows the public only name, phone and open branches", async () => {
  const tenant = await db.forContext(salon.ctx, (tx) => tx.tenant.findUniqueOrThrow({ where: { id: salon.ctx.tenantId } }));
  const pub = await findPublicSalon(tenant.slug);
  expect(Object.keys(pub ?? {}).sort()).toEqual(["branches", "categories", "name", "page", "phone", "services", "slug", "team"]);
  // No contact details of staff or customers leave the salon.
  expect(Object.keys(pub?.team[0] ?? {}).sort()).toEqual(["branchIds", "cannot", "id", "name", "title"]);
  expect(pub?.branches.map((b) => b.id)).toEqual([main]);
  expect(await findPublicSalon("no-such-salon")).toBeNull();
});
