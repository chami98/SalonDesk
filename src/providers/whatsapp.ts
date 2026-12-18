// WhatsApp Business Cloud API, built from its documentation; not yet exercised
// with a live business account.
import { identityDb } from "@/db";
import { isFake } from "./sms-gateways";

export type WhatsAppAccount = { phoneNumberId: string; token: string };
export type TemplateMessage = { to: string; template: string; language: string; params: string[]; preview: string };

export async function sendWhatsApp(account: WhatsAppAccount, m: TemplateMessage): Promise<void> {
  if (isFake()) {
    if (process.env.NODE_ENV === "production" && process.env.ALLOW_FAKE_PROVIDERS !== "true") {
      throw new Error("Fake providers are disabled in production");
    }
    if (account.token === "wrong") throw new Error("Invalid token");
    await identityDb.devMessage.create({ data: { channel: "whatsapp", recipient: m.to, body: `[${m.template}] ${m.preview}` } });
    return;
  }
  const res = await fetch(`https://graph.facebook.com/v27.0/${encodeURIComponent(account.phoneNumberId)}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${account.token}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(10_000),
    redirect: "error",
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: m.to.replace("+", ""),
      type: "template",
      template: {
        name: m.template,
        language: { code: m.language },
        components: m.params.length ? [{ type: "body", parameters: m.params.map((text) => ({ type: "text", text: text || "-" })) }] : [],
      },
    }),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    throw new Error(String(body.error?.message ?? `HTTP ${res.status}`).slice(0, 200));
  }
}
