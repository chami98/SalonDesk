/** Money is integer cents of LKR, as bigint. Never a float. */
export function parseRupees(input: string): bigint | null {
  const m = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(input.replace(/,/g, "").trim());
  if (!m) return null;
  return BigInt(m[1] as string) * 100n + BigInt((m[2] ?? "").padEnd(2, "0"));
}

/** Plain "1500" or "1500.50", for form fields. */
export function toRupeeInput(cents: bigint): string {
  const rest = cents % 100n;
  return rest === 0n ? String(cents / 100n) : `${cents / 100n}.${String(rest).padStart(2, "0")}`;
}

export function formatLkr(cents: bigint): string {
  if (cents < 0n) return `-${formatLkr(-cents)}`;
  const [whole = "0", part] = toRupeeInput(cents).split(".");
  return `Rs ${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}${part ? `.${part}` : ""}`;
}
