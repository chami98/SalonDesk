export type Rule = { kind: string; staffId: string | null; refId: string | null; fromCents: bigint | null; basisPoints: number };
export type SoldLine = { staffId: string; kind: "service" | "product"; refId: string | null; cents: number };

const bp = (cents: number, points: number) => Math.round((cents * points) / 10_000);

/**
 * One person's commission for a month. For each sale the most specific rule
 * wins: theirs for that item, the item's, theirs for that kind, then (services
 * only) the tier reached by their month's service sales, then the general rate.
 */
export function commission(lines: SoldLine[], rules: Rule[], staffId: string): number {
  const mine = lines.filter((l) => l.staffId === staffId);
  const serviceSales = mine.filter((l) => l.kind === "service").reduce((n, l) => n + l.cents, 0);
  const flat = rules.filter((r) => r.fromCents === null);
  const tier = rules
    .filter((r) => r.fromCents !== null && r.kind === "service" && Number(r.fromCents) <= serviceSales && (!r.staffId || r.staffId === staffId))
    .sort((a, b) => Number(b.fromCents) - Number(a.fromCents) || Number(Boolean(b.staffId)) - Number(Boolean(a.staffId)))[0];

  return mine.reduce((total, l) => {
    const find = (staff: string | null, ref: string | null) => flat.find((r) => r.kind === l.kind && r.staffId === staff && r.refId === ref);
    const rule =
      (l.refId ? (find(staffId, l.refId) ?? find(null, l.refId)) : undefined) ??
      find(staffId, null) ??
      (l.kind === "service" ? tier : undefined) ??
      find(null, null);
    return total + bp(l.cents, rule?.basisPoints ?? 0);
  }, 0);
}

export type Rates = { epfEmployeeBp: number; epfEmployerBp: number; etfEmployerBp: number; epfOnCommission: boolean };

export type Slip = {
  basic: number; allowance: number; commission: number; gross: number;
  epfEmployee: number; advances: number; net: number; epfEmployer: number; etfEmployer: number;
};

/** Money in cents. A net below zero means advances exceeded pay; it is shown, not hidden. */
export function payslip(p: { basic: number; allowance: number; commission: number; advances: number; epf: boolean }, r: Rates): Slip {
  const gross = p.basic + p.allowance + p.commission;
  const base = p.epf ? p.basic + p.allowance + (r.epfOnCommission ? p.commission : 0) : 0;
  const epfEmployee = bp(base, r.epfEmployeeBp);
  return {
    basic: p.basic, allowance: p.allowance, commission: p.commission, gross, epfEmployee, advances: p.advances,
    net: gross - epfEmployee - p.advances,
    epfEmployer: bp(base, r.epfEmployerBp),
    etfEmployer: bp(base, r.etfEmployerBp),
  };
}
