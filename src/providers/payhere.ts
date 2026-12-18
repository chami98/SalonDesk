// PayHere Checkout, built from the public documentation; not yet exercised with
// a live or sandbox merchant.
import { createHash } from "node:crypto";
import { safeEqual } from "@/lib/crypto";

export type Merchant = { id: string; secret: string; sandbox: boolean };

const md5 = (v: string) => createHash("md5").update(v).digest("hex").toUpperCase();
export const amountText = (cents: bigint) => `${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`;

export type Checkout = { action: string; fields: Record<string, string> };

export function checkout(
  m: Merchant,
  order: { id: string; cents: bigint; item: string; name: string; phone: string; returnUrl: string; notifyUrl: string },
): Checkout {
  const amount = amountText(order.cents);
  const [first, ...rest] = order.name.trim().split(/\s+/);
  return {
    action: `https://${m.sandbox ? "sandbox" : "www"}.payhere.lk/pay/checkout`,
    fields: {
      merchant_id: m.id,
      return_url: order.returnUrl,
      cancel_url: order.returnUrl,
      notify_url: order.notifyUrl,
      order_id: order.id,
      items: order.item,
      currency: "LKR",
      amount,
      first_name: first || "Customer",
      last_name: rest.join(" ") || "-",
      // PayHere requires these; a booking only has a phone number.
      email: "noreply@example.com",
      phone: order.phone,
      address: "-",
      city: "Colombo",
      country: "Sri Lanka",
      hash: md5(m.id + order.id + amount + "LKR" + md5(m.secret)),
    },
  };
}

export function notifySignature(m: Merchant, f: Record<string, string>): string {
  return md5(m.id + f.order_id + f.payhere_amount + f.payhere_currency + f.status_code + md5(m.secret));
}

/** True only for a genuine, successful payment of exactly this amount. */
export function paidInFull(m: Merchant, f: Record<string, string>, cents: bigint): boolean {
  return (
    f.merchant_id === m.id &&
    safeEqual(notifySignature(m, f), f.md5sig ?? "") &&
    f.status_code === "2" &&
    f.payhere_currency === "LKR" &&
    Number(f.payhere_amount) * 100 === Number(cents)
  );
}
