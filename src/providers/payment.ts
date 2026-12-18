import type { Merchant } from "./payhere";

/** The platform's own PayHere account, for plan payments. */
export function platformMerchant(): Merchant | null {
  const id = process.env.PLATFORM_PAYHERE_MERCHANT_ID;
  const secret = process.env.PLATFORM_PAYHERE_SECRET;
  return id && secret ? { id, secret, sandbox: process.env.PLATFORM_PAYHERE_LIVE !== "true" } : null;
}

export const testPaymentAllowed = () =>
  !platformMerchant() &&
  (process.env.PAYMENT_PROVIDER ?? "fake") === "fake" &&
  (process.env.NODE_ENV !== "production" || process.env.ALLOW_FAKE_PROVIDERS === "true");

export const onlinePaymentAvailable = () => Boolean(platformMerchant()) || testPaymentAllowed();
