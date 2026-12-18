import { identityDb } from "@/db";

export interface SmsProvider {
  send(to: string, body: string): Promise<void>;
}
export interface EmailProvider {
  send(to: string, subject: string, body: string): Promise<void>;
}

function assertFakeAllowed(): void {
  if (process.env.MESSAGING_PROVIDER !== "fake") {
    throw new Error("Only the fake messaging provider exists so far (checkpoint 1f adds real SMS)");
  }
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_FAKE_PROVIDERS !== "true") {
    throw new Error("Fake providers are disabled in production");
  }
}

export const sms: SmsProvider = {
  async send(to, body) {
    assertFakeAllowed();
    await identityDb.devMessage.create({ data: { channel: "sms", recipient: to, body } });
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
