import { describe, expect, it } from "vitest";
import { toCsv } from "@/lib/csv";
import { parseRange } from "@/lib/range";

describe("report periods", () => {
  it("counts both ends", () => {
    expect(parseRange({ range: "7" }, "2026-03-03")).toEqual({ preset: "7", from: "2026-02-25", to: "2026-03-03" });
    expect(parseRange({ range: "month" }, "2026-03-03").from).toBe("2026-03-01");
  });
  it("orders custom dates and ignores nonsense", () => {
    expect(parseRange({ range: "custom", from: "2026-03-09", to: "2026-03-01" }, "2026-03-10")).toMatchObject({ from: "2026-03-01", to: "2026-03-09" });
    expect(parseRange({ range: "custom", from: "x", to: "y" }, "2026-03-10")).toMatchObject({ from: "2026-03-10", to: "2026-03-10" });
  });
});

it("quotes CSV and defuses spreadsheet formulas", () => {
  expect(toCsv([['=HYPERLINK("x")', "a,b", -5, "-5.00"]])).toBe('\uFEFF"\'=HYPERLINK(""x"")","a,b","-5","-5.00"\r\n');
});
