import { describe, expect, it } from "vitest";
import { billStatus, billTotals } from "@/lib/bill-math";
import { rasterize } from "@/lib/escpos";

const lines = [{ qty: 2, unitCents: 50_000 }, { qty: 1, unitCents: 33_333 }];

describe("bill totals", () => {
  it("adds, discounts and tips in whole cents", () => {
    expect(billTotals(lines, { kind: "percent", basisPoints: 1000 }, [], true, 5000)).toMatchObject({
      subtotal: 133_333, discount: 13_333, total: 120_000, tip: 5000, due: 125_000, tax: 0,
    });
  });
  it("never discounts below zero", () => {
    expect(billTotals(lines, { kind: "amount", cents: 999_999 }, [], true).due).toBe(0);
  });
  it("adds exclusive tax and extracts inclusive tax, with parts that sum exactly", () => {
    const taxes = [{ name: "VAT", basisPoints: 1800 }, { name: "SSCL", basisPoints: 250 }];
    const added = billTotals([{ qty: 1, unitCents: 100_001 }], null, taxes, false);
    const inside = billTotals([{ qty: 1, unitCents: 100_001 }], null, taxes, true);
    expect(added.total).toBe(100_001 + added.tax);
    expect(inside.total).toBe(100_001);
    for (const t of [added, inside]) {
      expect(t.taxes.reduce((n, x) => n + x.cents, 0)).toBe(t.tax);
      expect(Number.isInteger(t.tax)).toBe(true);
    }
  });
  it("names the payment state", () => {
    expect([billStatus(100, 100), billStatus(100, 40), billStatus(100, 0)]).toEqual(["PAID", "PARTIAL", "UNPAID"]);
  });
});

it("packs a picture into printer raster commands", () => {
  const rgba = new Uint8ClampedArray(16 * 2 * 4).fill(255);
  rgba.set([0, 0, 0, 255], 0); // top-left black
  const out = rasterize(rgba, 16, 2);
  expect([...out.slice(0, 2)]).toEqual([0x1b, 0x40]);
  expect([...out.slice(2, 10)]).toEqual([0x1d, 0x76, 0x30, 0, 2, 0, 2, 0]);
  expect([...out.slice(10, 14)]).toEqual([0x80, 0, 0, 0]);
});
