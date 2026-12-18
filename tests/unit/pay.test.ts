import { describe, expect, it } from "vitest";
import { formatLkr } from "@/domain/money";
import { commission, payslip, type Rule } from "@/lib/pay";

const rule = (over: Partial<Rule>): Rule => ({ kind: "service", staffId: null, refId: null, fromCents: null, basisPoints: 0, ...over });
const sale = (cents: number, over = {}) => ({ staffId: "a", kind: "service" as const, refId: "cut", cents, ...over });

describe("commission", () => {
  const rules = [rule({ basisPoints: 1000 }), rule({ fromCents: 100_000n, basisPoints: 2000 }), rule({ kind: "product", basisPoints: 500 })];
  it("moves every service sale up once the tier is reached", () => {
    expect(commission([sale(90_000)], rules, "a")).toBe(9_000);
    expect(commission([sale(90_000), sale(20_000)], rules, "a")).toBe(22_000);
  });
  it("prefers the most specific rule, and counts products separately", () => {
    const all = [...rules, rule({ staffId: "a", basisPoints: 3000 }), rule({ refId: "cut", basisPoints: 4000 }), rule({ staffId: "a", refId: "cut", basisPoints: 5000 })];
    expect(commission([sale(10_000)], all, "a")).toBe(5_000);
    expect(commission([sale(10_000, { staffId: "b" })], all, "b")).toBe(4_000);
    expect(commission([sale(10_000, { refId: "dye" })], all, "a")).toBe(3_000);
    expect(commission([sale(10_000, { kind: "product", refId: "gel" })], all, "a")).toBe(500);
  });
});

it("works out EPF, ETF and net pay", () => {
  const rates = { epfEmployeeBp: 800, epfEmployerBp: 1200, etfEmployerBp: 300, epfOnCommission: false };
  expect(payslip({ basic: 4_000_000, allowance: 0, commission: 1_000_000, advances: 500_000, epf: true }, rates)).toMatchObject({
    gross: 5_000_000, epfEmployee: 320_000, epfEmployer: 480_000, etfEmployer: 120_000, net: 4_180_000,
  });
  expect(payslip({ basic: 1000, allowance: 0, commission: 0, advances: 0, epf: false }, rates)).toMatchObject({ epfEmployee: 0, net: 1000 });
});

it("writes negative amounts with the sign in front", () => {
  expect([formatLkr(-250_050n), formatLkr(-50n), formatLkr(5n)]).toEqual(["-Rs 2,500.50", "-Rs 0.50", "Rs 0.05"]);
});
