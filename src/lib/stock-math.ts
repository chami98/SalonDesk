/**
 * Which deliveries are probably still on the shelf. Older stock is assumed to
 * be used first, so what is left belongs to the latest-expiring deliveries.
 */
export function expiringOnShelf(onHand: number, deliveries: { qty: number; expiresOn: string | null }[], before: string): { qty: number; expiresOn: string }[] {
  let left = onHand;
  const out: { qty: number; expiresOn: string }[] = [];
  const latestFirst = [...deliveries].sort((a, b) => (b.expiresOn ?? "9999").localeCompare(a.expiresOn ?? "9999"));
  for (const d of latestFirst) {
    if (left <= 0) break;
    const qty = Math.min(left, d.qty);
    left -= qty;
    if (d.expiresOn && d.expiresOn <= before) out.push({ qty, expiresOn: d.expiresOn });
  }
  return out.sort((a, b) => a.expiresOn.localeCompare(b.expiresOn));
}
