// Built from the providers' public API documentation; not yet exercised with a
// live account.
import { smsSegments } from "@/lib/sms-segments";
import { identityDb } from "@/db";

export type GatewayName = "textlk" | "notifylk";
export type Credentials = { apiKey: string; userId?: string; senderId: string };
export interface Gateway {
  send(to: string, body: string): Promise<void>;
  /** Rupees left, or null when the provider offers no way to ask. */
  balance(): Promise<number | null>;
}

async function call(url: string, init: RequestInit): Promise<{ status?: string; message?: string; data?: unknown }> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(10_000), redirect: "error" });
  const body = (await res.json().catch(() => ({}))) as { status?: string; message?: string; data?: unknown };
  if (!res.ok || body.status !== "success") throw new Error(String(body.message ?? `HTTP ${res.status}`).slice(0, 200));
  return body;
}

function textlk(c: Credentials): Gateway {
  return {
    async send(to, body) {
      await call("https://app.text.lk/api/v3/sms/send", {
        method: "POST",
        headers: { Authorization: `Bearer ${c.apiKey}`, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ recipient: to.replace("+", ""), sender_id: c.senderId, type: "plain", message: body }),
      });
    },
    balance: async () => null,
  };
}

function notifylk(c: Credentials): Gateway {
  const auth = { user_id: c.userId ?? "", api_key: c.apiKey };
  return {
    async send(to, body) {
      const form = new URLSearchParams({ ...auth, sender_id: c.senderId, to: to.replace("+", ""), message: body });
      if (smsSegments(body).unicode) form.set("type", "unicode");
      await call("https://app.notify.lk/api/v1/send", { method: "POST", body: form });
    },
    async balance() {
      const res = await call(`https://app.notify.lk/api/v1/status?${new URLSearchParams(auth)}`, {});
      const n = Number((res.data as { acc_balance?: unknown } | undefined)?.acc_balance);
      return Number.isFinite(n) ? n : null;
    },
  };
}

/** Records instead of sending. An API key of "wrong" fails, to test refusals. */
function fake(c: Credentials): Gateway {
  return {
    async send(to, body) {
      if (c.apiKey === "wrong") throw new Error("Invalid API key");
      await identityDb.devMessage.create({ data: { channel: "sms", recipient: to, body } });
    },
    balance: async () => 1500,
  };
}

export const isFake = () => (process.env.MESSAGING_PROVIDER ?? "fake") === "fake";

/**
 * In test mode nothing leaves the machine, except SMS from a salon's own connected
 * account when SALON_SMS_LIVE is "true". Sign-in codes and email stay in the test inbox.
 */
export const usesFake = (salonsOwn: boolean) => isFake() && !(salonsOwn && process.env.SALON_SMS_LIVE === "true");

export function gateway(name: GatewayName, credentials: Credentials, salonsOwn = false): Gateway {
  if (usesFake(salonsOwn)) {
    if (process.env.NODE_ENV === "production" && process.env.ALLOW_FAKE_PROVIDERS !== "true") {
      throw new Error("Fake providers are disabled in production");
    }
    return fake(credentials);
  }
  return name === "textlk" ? textlk(credentials) : notifylk(credentials);
}
