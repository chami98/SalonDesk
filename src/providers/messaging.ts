import { identityDb } from "@/db";
import { gateway, isFake, type GatewayName } from "./sms-gateways";

export interface SmsProvider {
  send(to: string, body: string): Promise<void>;
}
export interface EmailProvider {
  send(to: string, subject: string, body: string): Promise<void>;
}

/** False when there is nowhere for an email to go: no real provider exists yet. */
export const emailAvailable = () =>
  (process.env.MESSAGING_PROVIDER ?? "fake") === "fake" &&
  (process.env.NODE_ENV !== "production" || process.env.ALLOW_FAKE_PROVIDERS === "true");

/** False when the platform has no account to text from. */
export const smsAvailable = () =>
  (process.env.MESSAGING_PROVIDER ?? "fake") === "fake"
    ? process.env.NODE_ENV !== "production" || process.env.ALLOW_FAKE_PROVIDERS === "true"
    : Boolean(process.env.PLATFORM_SMS_API_KEY && process.env.PLATFORM_SMS_SENDER_ID);

function assertFakeAllowed(): void {
  if (process.env.MESSAGING_PROVIDER !== "fake") {
    throw new Error("No real email provider is configured yet");
  }
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_FAKE_PROVIDERS !== "true") {
    throw new Error("Fake providers are disabled in production");
  }
}

/** The platform's own account: sign-in codes, and salons that have not connected one. */
export const sms: SmsProvider = {
  async send(to, body) {
    const name = (isFake() ? "textlk" : process.env.MESSAGING_PROVIDER) as GatewayName;
    await gateway(name, {
      apiKey: process.env.PLATFORM_SMS_API_KEY ?? "",
      userId: process.env.PLATFORM_SMS_USER_ID,
      senderId: process.env.PLATFORM_SMS_SENDER_ID ?? "",
    }).send(to, body);
  },
};

export const email: EmailProvider = {
  async send(to, subject, body) {
    assertFakeAllowed();
    await identityDb.devMessage.create({
      data: { channel: "email", recipient: to, body: `${subject}\n${body}` },
    });
  },
};
