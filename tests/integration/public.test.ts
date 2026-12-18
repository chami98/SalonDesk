import { randomInt } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { db, identityDb } from "@/db";
import { applyTemplate } from "@/domain/catalog";
import { imageType, readImage, saveImage } from "@/domain/media";
import { savePage } from "@/domain/page";
import {
  cancelByToken, confirmBooking, findPublicSalon, managedBooking, managedSlots, publicSlots, requestBookingCode, rescheduleByToken, toIcs,
} from "@/domain/public";
import { contrast, onAccent, THEMES, themeVars } from "@/config/themes";
import { addDays, colomboDate, weekdayOf } from "@/lib/time";
import { newSalon } from "./helpers";

let salon: Awaited<ReturnType<typeof newSalon>>;
let slug: string;
let branchId: string;
let serviceId: string;
const date = addDays(colomboDate(), 3);
const phone = () => `+9476${String(randomInt(0, 10_000_000)).padStart(7, "0")}`;
const query = () => ({ branchId, date, serviceIds: [serviceId], staffId: null });

beforeAll(async () => {
  salon = await newSalon(`Public ${randomInt(1_000_000)}`);
  await applyTemplate(salon, "gents");
  slug = (await db.forContext(salon.ctx, (tx) => tx.tenant.findUniqueOrThrow({ where: { id: salon.ctx.tenantId } }))).slug;
  branchId = (await db.forContext(salon.ctx, (tx) => tx.branch.findFirstOrThrow())).id;
  serviceId = (await db.forContext(salon.ctx, (tx) => tx.service.findFirstOrThrow({ where: { nameEn: "Gents haircut" } }))).id;
});

async function codeFor(to: string) {
  const m = await identityDb.devMessage.findFirstOrThrow({ where: { recipient: to }, orderBy: { createdAt: "desc" } });
  return /\b\d{6}\b/.exec(m.body)![0];
}

async function book(start: number, to = phone(), name = "Saman") {
  await requestBookingCode(slug, to, `ip-${to}`);
  return confirmBooking(slug, { ...query(), start, name, phone: to, code: await codeFor(to), marketing: false });
}

describe("online booking", () => {
  it("offers times within opening hours only", async () => {
    const slots = await publicSlots(slug, query(), "a");
    expect(slots[0]).toBe(540);
    expect(slots.at(-1)).toBe(1140 - 30);
    expect(await publicSlots(slug, { ...query(), date: addDays(colomboDate(), -1) }, "a")).toEqual([]);
    expect(weekdayOf(date)).toBeGreaterThanOrEqual(0);
  });

  it("needs the right code", async () => {
    const to = phone();
    await requestBookingCode(slug, to, "b");
    const code = await codeFor(to);
    const bad = code === "000000" ? "111111" : "000000";
    await expect(confirmBooking(slug, { ...query(), start: 600, name: "X", phone: to, code: bad, marketing: false })).rejects.toThrow("forbidden");
  });

  it("books, refuses a taken time, and lets the customer move and cancel", async () => {
    const to = phone();
    const token = await book(600, to);
    expect((await identityDb.devMessage.findFirstOrThrow({ where: { recipient: to }, orderBy: { createdAt: "desc" } })).body).toContain(`/b/${token}`);
    expect(await publicSlots(slug, query(), "c")).not.toContain(600);
    await expect(book(600)).rejects.toThrow("clash");

    const b = await managedBooking(token);
    expect(b).toMatchObject({ changeable: true, status: "BOOKED" });
    expect(await managedSlots(token, date)).toContain(600); // its own time counts as free
    await rescheduleByToken(token, date, 660);
    expect(await publicSlots(slug, query(), "c")).toContain(600);
    await cancelByToken(token);
    expect((await managedBooking(token))?.status).toBe("CANCELLED");
    expect(await publicSlots(slug, query(), "c")).toContain(660);
    await expect(rescheduleByToken(token, date, 720)).rejects.toThrow("forbidden");
  });

  it("never renames a customer the salon already knows", async () => {
    const to = phone();
    await book(720, to, "Real Name");
    await identityDb.phoneOtp.deleteMany();
    await book(780, to, "Someone else");
    const c = await db.forContext(salon.ctx, (tx) => tx.customer.findFirstOrThrow({ where: { phone: to } }));
    expect(c.name).toBe("Real Name");
  });

  it("rejects unknown links", async () => {
    expect(await managedBooking("x".repeat(24))).toBeNull();
    expect(await findPublicSalon("../etc")).toBeNull();
  });

  it("limits codes per number", async () => {
    const to = phone();
    for (let i = 0; i < 3; i++) await requestBookingCode(slug, to, `n${i}`);
    await expect(requestBookingCode(slug, to, "n4")).rejects.toThrow("tooMany");
  });
});

describe("public page", () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0]);
  it("accepts only real images and only the salon's own", async () => {
    expect(imageType(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    const id = await saveImage(salon, png);
    expect((await readImage(id))?.mime).toBe("image/png");
    const other = await newSalon("Thief");
    await savePage(other, {
      theme: "noir", accent: "#ff0000", tagline: "", about: "", logoId: id, coverId: null, galleryIds: [id], hidden: [],
      instagram: "", facebook: "", tiktok: "", whatsapp: "",
    });
    const page = await db.forContext(other.ctx, (tx) => tx.salonPage.findUniqueOrThrow({ where: { tenantId: other.ctx.tenantId } }));
    expect([page.logoId, page.galleryIds]).toEqual([null, []]);
  });

  it("saves what the editor sends back for untouched fields", async () => {
    const stored = (await findPublicSalon(slug))!.page;
    await savePage(salon, { ...stored, tagline: "Hello" } as Parameters<typeof savePage>[1]);
    expect((await findPublicSalon(slug))!.page.tagline).toBe("Hello");
  });

  it("refuses script links", async () => {
    await expect(savePage(salon, {
      theme: "classic", accent: "#000000", tagline: "", about: "", logoId: null, coverId: null, galleryIds: [], hidden: [],
      instagram: "javascript:alert(1)", facebook: "", tiktok: "", whatsapp: "",
    })).rejects.toThrow();
  });

  it("stays readable with any accent colour", () => {
    for (const accent of ["#ffff00", "#000000", "#ffffff", "#777777"]) {
      expect(contrast(accent, onAccent(accent))).toBeGreaterThanOrEqual(4.5);
      for (const theme of Object.keys(THEMES) as (keyof typeof THEMES)[]) {
        expect(contrast(themeVars(theme, accent)["--accent-text"]!, THEMES[theme].background)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("writes a calendar file", () => {
    const ics = toIcs({ startsAt: "2026-12-20T04:30:00.000Z", endsAt: "2026-12-20T05:00:00.000Z", title: "A, B", location: "Kandy" }, "u1");
    expect(ics).toContain("DTSTART:20261220T043000Z");
    expect(ics).toContain("SUMMARY:A\\, B");
  });
});
