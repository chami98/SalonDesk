import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/db";
import { saveService, createCategory } from "@/domain/catalog";
import { runOp } from "@/domain/ops";
import { snapshot } from "@/domain/snapshot";
import { atMinutes, colomboDate, addDays } from "@/lib/time";
import { uuidv7 } from "@/lib/uuid";
import { newSalon } from "./helpers";

let salon: Awaited<ReturnType<typeof newSalon>>;
let branchId: string;
let staffId: string;
let cut: string;
let colour: string;
const day = addDays(colomboDate(), 1);
const at = (minutes: number) => atMinutes(day, minutes).toISOString();

beforeAll(async () => {
  salon = await newSalon("Bookings");
  branchId = (await db.forContext(salon.ctx, (tx) => tx.branch.findFirstOrThrow())).id;
  staffId = (await db.forContext(salon.ctx, (tx) => tx.staffProfile.findFirstOrThrow())).id;
  const categoryId = await createCategory(salon, { nameEn: "Hair", nameSi: "", nameTa: "" });
  const base = { categoryId, nameSi: "", nameTa: "", processingMin: 0, finishMin: 0, bufferMin: 0, price: "1000", priceFrom: false };
  cut = await saveService(salon, null, { ...base, nameEn: "Cut", durationMin: 30 });
  colour = await saveService(salon, null, { ...base, nameEn: "Colour", durationMin: 20, processingMin: 40, finishMin: 20 });
});

const create = (minutes: number, serviceId: string, over: object = {}, opId = uuidv7()) => ({
  opId,
  type: "booking.create",
  payload: { id: uuidv7(), branchId, startsAt: at(minutes), items: [{ serviceId, staffId }], ...over },
});
const count = () => db.forContext(salon.ctx, (tx) => tx.booking.count());

describe("double booking", () => {
  it("lets only one of two simultaneous bookings through", async () => {
    const results = await Promise.all([runOp(salon, create(600, cut)), runOp(salon, create(600, cut))]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)?.error).toBe("clash");
  });

  it("allows another customer while colour is processing, but not during the finish", async () => {
    expect((await runOp(salon, create(720, colour))).ok).toBe(true); // busy 12:00-12:20 and 13:00-13:20
    expect((await runOp(salon, create(750, cut))).ok).toBe(true);
    expect((await runOp(salon, create(780, cut))).error).toBe("clash");
  });

  it("frees the time when cancelled, and checks again on restore", async () => {
    const first = create(900, cut);
    await runOp(salon, first);
    const status = (s: string) => runOp(salon, { opId: uuidv7(), type: "booking.status", payload: { id: first.payload.id, status: s } });
    expect((await status("CANCELLED")).ok).toBe(true);
    expect((await runOp(salon, create(900, cut))).ok).toBe(true);
    expect((await status("BOOKED")).error).toBe("clash");
  });

  it("refuses a move onto busy time and keeps the old slot", async () => {
    const booking = create(960, cut);
    await runOp(salon, booking);
    const move = (m: number) => runOp(salon, { opId: uuidv7(), type: "booking.move", payload: { id: booking.payload.id, startsAt: at(m) } });
    expect((await move(600)).error).toBe("clash");
    const row = await db.forContext(salon.ctx, (tx) => tx.booking.findUniqueOrThrow({ where: { id: booking.payload.id }, include: { segments: true } }));
    expect(row.startsAt.toISOString()).toBe(at(960));
    expect(row.segments).toHaveLength(1);
    expect((await move(1020)).ok).toBe(true);
  });
});

it("applies a retried operation once, even when both arrive together", async () => {
  const op = create(1080, cut, { customer: { id: uuidv7(), name: "Saman", phone: "0771112222" } });
  const before = await count();
  const results = await Promise.all([runOp(salon, op), runOp(salon, op), runOp(salon, op)]);
  expect(results.every((r) => r.ok)).toBe(true);
  expect((await runOp(salon, op)).ok).toBe(true);
  expect(await count()).toBe(before + 1);
});

it("treats one phone number as one customer", async () => {
  const save = (name: string) => runOp(salon, { opId: uuidv7(), type: "customer.save", payload: { id: uuidv7(), name, phone: "0773334444" } });
  await save("Kamal");
  await save("Kamal Perera");
  const rows = await db.forContext(salon.ctx, (tx) => tx.customer.findMany({ where: { phone: "+94773334444" } }));
  expect(rows.map((r) => r.name)).toEqual(["Kamal Perera"]);
});

it("limits what a stylist can do and see", async () => {
  const stylist = { ...salon, role: "STYLIST" as const };
  expect((await runOp(stylist, create(1140, cut))).error).toBe("forbidden");
  const snap = await snapshot(stylist);
  expect(snap.customers.length).toBeGreaterThan(0);
  expect(snap.customers.every((c) => c.phone === null)).toBe(true);
});

it("gives another salon nothing", async () => {
  const other = await newSalon("Nosy");
  const snap = await snapshot(other);
  expect([snap.bookings.length, snap.customers.length, snap.services.length]).toEqual([0, 0, 0]);
  expect((await runOp(other, create(1200, cut))).ok).toBe(false);
});
