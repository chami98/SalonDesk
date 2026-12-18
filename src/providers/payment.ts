/** Online payment. Only the test provider exists until the PayHere checkout (deposits). */
export const onlinePaymentAvailable = () =>
  (process.env.PAYMENT_PROVIDER ?? "fake") === "fake" &&
  (process.env.NODE_ENV !== "production" || process.env.ALLOW_FAKE_PROVIDERS === "true");
