import { z } from "zod";
import { PLACEHOLDERS, DEFAULT_TEMPLATES, LANGUAGES, TEMPLATE_KINDS, type Language, type TemplateKind } from "@/config/message-templates";
import { db, system, type TenantContext, type Tx } from "@/db";
import { decrypt, encrypt, hmac, safeEqual } from "@/lib/crypto";
import { toLkMobile } from "@/lib/phone";

import { smsSegments } from "@/lib/sms-segments";
import { atMinutes, colomboDate, minutesInto, timeLabel } from "@/lib/time";
import { sms } from "@/providers/messaging";
import { sendWhatsApp } from "@/providers/whatsapp";
import { gateway, type Credentials, type GatewayName } from "@/providers/sms-gateways";
import { audit } from "./audit";
import { entitlements, requireFeature } from "./entitlements";
import { DomainError } from "./errors";
import { authorize, type Actor } from "./permissions";
import { allow } from "@/db/throttle";

/** Marketing is only sent between these times, Sri Lanka time. */
const MARKETING_FROM = 8 * 60;
const MARKETING_TO = 20 * 60;
const workerContext = (tenantId: string): TenantContext => ({ userId: "00000000-0000-0000-0000-000000000000", tenantId, branchIds: "*" });

export const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole);

export async function queueMessage(
  tx: Tx,
  tenantId: string,
  input: { kind: string; to: string; body: string; sendAfter?: Date; params?: string[] },
): Promise<string> {
  const row = await tx.messageLog.create({
    data: { tenantId, kind: input.kind, recipient: input.to, body: input.body, segments: smsSegments(input.body).segments, sendAfter: input.sendAfter, params: input.params },
  });
  return row.id;
}

/** Writes the salon's own wording (or the default) and queues it. */
export async function queueFromTemplate(tx: Tx, tenantId: string, kind: TemplateKind, to: string, values: Record<string, string>) {
  const language = ((await tx.messagingSettings.findUnique({ where: { tenantId } }))?.language ?? "en") as Language;
  const own = await tx.messageTemplate.findUnique({ where: { tenantId_kind_language: { tenantId, kind, language } } });
  return queueMessage(tx, tenantId, {
    kind,
    to,
    body: fill(own?.body ?? DEFAULT_TEMPLATES[kind][language], values),
    params: PLACEHOLDERS[kind].map((p) => values[p] ?? ""),
  });
}

const monthStart = () => atMinutes(`${colomboDate().slice(0, 7)}-01`, 0);

/** The plan's allowance on the shared account, unless the server overrides it. */
export async function platformUsage(tx: Tx, tenantId: string) {
  const r = await tx.messageLog.aggregate({
    where: { via: "platform", status: { in: ["SENDING", "SENT"] }, createdAt: { gte: monthStart() } },
    _sum: { segments: true },
  });
  const override = process.env.PLATFORM_SMS_MONTHLY_CAP;
  return { used: r._sum.segments ?? 0, cap: override ? Number(override) : (await entitlements(tx, tenantId)).smsCap };
}

function credentialsOf(secret: string, senderId: string): Credentials {
  const s = JSON.parse(decrypt(secret)) as { apiKey: string; userId?: string };
  return { ...s, senderId };
}

/** WhatsApp first when the salon has set it up for this kind of message; false means use SMS. */
async function viaWhatsApp(ctx: TenantContext, message: { id: string; kind: string; recipient: string; body: string; params: string[] }) {
  const s = await db.forContext(ctx, (tx) => tx.messagingSettings.findUnique({ where: { tenantId: ctx.tenantId } }));
  const template = (s?.waTemplates as Record<string, string> | null)?.[message.kind];
  if (!s?.waPhoneNumberId || !s.waSecret || !template) return false;
  try {
    await sendWhatsApp(
      { phoneNumberId: s.waPhoneNumberId, token: decrypt(s.waSecret) },
      { to: message.recipient, template, language: s.language, params: message.params, preview: message.body },
    );
  } catch (e) {
    console.warn("whatsapp:", e instanceof Error ? e.message : e);
    return false;
  }
  await db.forContext(ctx, (tx) =>
    tx.messageLog.update({ where: { id: message.id }, data: { status: "SENT", channel: "whatsapp", via: "salon", sentAt: new Date() } }),
  );
  return true;
}

/** Sends one queued message. Claiming it first means it is never sent twice. */
export async function deliver(tenantId: string, id: string): Promise<void> {
  const ctx = workerContext(tenantId);
  const job = await db.forContext(ctx, async (tx) => {
    const claimed = await tx.messageLog.updateMany({ where: { id, status: "QUEUED" }, data: { status: "SENDING" } });
    if (!claimed.count) return null;
    const message = await tx.messageLog.findUniqueOrThrow({ where: { id } });
    const settings = await tx.messagingSettings.findUnique({ where: { tenantId } });
    const own = settings?.provider && settings.secret && settings.senderId ? settings : null;
    if (!own) {
      const { used, cap } = await platformUsage(tx, tenantId);
      // This message is already counted in `used`.
      if (used + message.segments > cap) return { message, own, capped: true };
      await tx.messageLog.update({ where: { id }, data: { via: "platform" } });
    }
    return { message, own, capped: false };
  });
  if (!job) return;
  if (await viaWhatsApp(ctx, job.message)) return;

  let error: string | null = job.capped ? "cap" : null;
  if (!error) {
    try {
      const { own, message } = job;
      if (own) await gateway(own.provider as GatewayName, credentialsOf(own.secret!, own.senderId!), true).send(message.recipient, message.body);
      else await sms.send(message.recipient, message.body);
    } catch (e) {
      error = e instanceof Error ? e.message.slice(0, 200) : "failed";
    }
  }
  await db.forContext(ctx, (tx) =>
    tx.messageLog.update({
      where: { id },
      data: error
        ? { status: "FAILED", error }
        : { status: "SENT", sentAt: new Date(), via: job.own ? "salon" : "platform" },
    }),
  );
}

/** One pass of the background sender: queue due reminders, then send what is waiting. */
export async function processDue(): Promise<void> {
  for (const { tenant_id } of await system.reminderTenants()) {
    await db.forContext(workerContext(tenant_id), async (tx) => {
      const hours = (await tx.messagingSettings.findUnique({ where: { tenantId: tenant_id } }))?.reminderHours ?? 24;
      const bookings = await tx.booking.findMany({
        where: {
          status: { in: ["BOOKED", "CONFIRMED"] },
          remindedAt: null,
          startsAt: { gt: new Date(), lte: new Date(Date.now() + hours * 3_600_000) },
        },
        include: { customer: true, tenant: true },
      });
      for (const b of bookings) {
        const claimed = await tx.booking.updateMany({ where: { id: b.id, remindedAt: null }, data: { remindedAt: new Date() } });
        if (!claimed.count || !b.customer?.phone || b.customer.erasedAt) continue;
        await queueFromTemplate(tx, tenant_id, "booking_reminder", b.customer.phone, {
          salon: b.tenant.name,
          name: b.customer.name,
          date: colomboDate(b.startsAt),
          time: timeLabel(b.startsAt),
        });
      }
    });
  }
  for (const m of await system.dueMessages()) await deliver(m.tenant_id, m.id);
}

// ---- Settings -------------------------------------------------------------

export const connectInput = z.object({
  provider: z.enum(["textlk", "notifylk"]),
  senderId: z.string().trim().regex(/^[A-Za-z0-9 ._-]{3,11}$/),
  apiKey: z.string().trim().min(3).max(300),
  userId: z.string().trim().max(100).default(""),
  testPhone: z.string(),
});

/** Saves the salon's SMS account only after a test message goes through. */
export async function connectSms(actor: Actor, input: z.input<typeof connectInput>): Promise<void> {
  authorize(actor, "salon.manage");
  const data = connectInput.parse(input);
  const to = toLkMobile(data.testPhone);
  if (!to || (data.provider === "notifylk" && !data.userId)) throw new DomainError("invalid");
  if (!(await allow(`sms-connect:${actor.ctx.tenantId}`, 5, 3600))) throw new DomainError("tooMany");
  const secret = { apiKey: data.apiKey, userId: data.userId || undefined };
  try {
    await gateway(data.provider, { ...secret, senderId: data.senderId }, true).send(to, "Test message: your SMS account is connected.");
  } catch {
    throw new DomainError("invalid");
  }
  const tenantId = actor.ctx.tenantId;
  const values = { provider: data.provider, senderId: data.senderId, secret: encrypt(JSON.stringify(secret)), connectedAt: new Date() };
  await db.forContext(actor.ctx, async (tx) => {
    await tx.messagingSettings.upsert({ where: { tenantId }, create: { tenantId, ...values }, update: values });
    await audit(tx, actor.ctx, "sms.connected", "Messaging", tenantId, { provider: data.provider, senderId: data.senderId });
  });
}

export async function disconnectSms(actor: Actor): Promise<void> {
  authorize(actor, "salon.manage");
  await db.forContext(actor.ctx, async (tx) => {
    await tx.messagingSettings.updateMany({ data: { provider: null, senderId: null, secret: null, connectedAt: null } });
    await audit(tx, actor.ctx, "sms.disconnected", "Messaging", actor.ctx.tenantId);
  });
}

export const preferencesInput = z.object({
  language: z.enum(LANGUAGES),
  reminderHours: z.number().int().min(0).max(168),
  centsPerSegment: z.number().int().min(0).max(100_000),
});

export async function savePreferences(actor: Actor, input: z.input<typeof preferencesInput>): Promise<void> {
  authorize(actor, "salon.manage");
  const data = preferencesInput.parse(input);
  const tenantId = actor.ctx.tenantId;
  await db.forContext(actor.ctx, (tx) => tx.messagingSettings.upsert({ where: { tenantId }, create: { tenantId, ...data }, update: data }));
}

export const templateInput = z.object({ kind: z.enum(TEMPLATE_KINDS), language: z.enum(LANGUAGES), body: z.string().trim().max(600) });

/** An empty body goes back to the default wording. */
export async function saveTemplate(actor: Actor, input: z.input<typeof templateInput>): Promise<void> {
  authorize(actor, "salon.manage");
  const { body, ...key } = templateInput.parse(input);
  const where = { tenantId_kind_language: { tenantId: actor.ctx.tenantId, ...key } };
  await db.forContext(actor.ctx, async (tx) => {
    if (!body || body === DEFAULT_TEMPLATES[key.kind][key.language]) await tx.messageTemplate.deleteMany({ where: { ...key } });
    else await tx.messageTemplate.upsert({ where, create: { tenantId: actor.ctx.tenantId, ...key, body }, update: { body } });
  });
}

export async function smsBalance(actor: Actor): Promise<number | null> {
  authorize(actor, "salon.manage");
  const s = await db.forContext(actor.ctx, (tx) => tx.messagingSettings.findUnique({ where: { tenantId: actor.ctx.tenantId } }));
  if (!s?.provider || !s.secret || !s.senderId) return null;
  return gateway(s.provider as GatewayName, credentialsOf(s.secret, s.senderId), true)
    .balance()
    .catch(() => null);
}

export const whatsAppInput = z.object({
  phoneNumberId: z.string().trim().regex(/^\d{5,30}$/),
  /** Empty keeps the stored token. */
  token: z.string().trim().max(600),
  templates: z.partialRecord(z.enum(TEMPLATE_KINDS), z.string().trim().regex(/^[a-z0-9_]{0,100}$/)),
});

export async function saveWhatsApp(actor: Actor, input: z.input<typeof whatsAppInput>): Promise<void> {
  authorize(actor, "salon.manage");
  const data = whatsAppInput.parse(input);
  const tenantId = actor.ctx.tenantId;
  const templates = Object.fromEntries(Object.entries(data.templates).filter(([, name]) => name));
  await db.forContext(actor.ctx, async (tx) => {
    const before = await tx.messagingSettings.findUnique({ where: { tenantId } });
    if (!data.token && !before?.waSecret) throw new DomainError("invalid");
    const values = { waPhoneNumberId: data.phoneNumberId, waTemplates: templates, ...(data.token ? { waSecret: encrypt(data.token) } : {}) };
    await tx.messagingSettings.upsert({ where: { tenantId }, create: { tenantId, ...values }, update: values });
    await audit(tx, actor.ctx, "whatsapp.connected", "Messaging", tenantId);
  });
}

export async function disconnectWhatsApp(actor: Actor): Promise<void> {
  authorize(actor, "salon.manage");
  await db.forContext(actor.ctx, (tx) => tx.messagingSettings.updateMany({ data: { waPhoneNumberId: null, waSecret: null, waTemplates: {} } }));
}

// ---- Marketing ------------------------------------------------------------

export const AUDIENCES = ["all", "recent", "inactive"] as const;
export type Audience = (typeof AUDIENCES)[number];

export const optOutToken = (customerId: string) => `${customerId}.${hmac(`optout:${customerId}`).slice(0, 16)}`;
export const optOutLine = (customerId: string) => `\nStop: ${process.env.BETTER_AUTH_URL}/u/${optOutToken(customerId)}`;

/** Only people who consented and have not opted out. "Inactive" means no visit for 60 days. */
async function recipients(tx: Tx, audience: Audience) {
  const day = 86_400_000;
  const visited = (days: number) => {
    const since = new Date(Date.now() - days * day);
    return {
      OR: [
        { bookings: { some: { startsAt: { gte: since, lte: new Date() }, status: { notIn: ["CANCELLED", "NO_SHOW"] as ("CANCELLED" | "NO_SHOW")[] } } } },
        { bills: { some: { createdAt: { gte: since }, status: { not: "VOID" as const } } } },
      ],
    };
  };
  return tx.customer.findMany({
    where: {
      consentAt: { not: null },
      optedOutAt: null,
      erasedAt: null,
      phone: { not: null },
      ...(audience === "recent" ? visited(30) : audience === "inactive" ? { NOT: visited(60), createdAt: { lt: new Date() } } : {}),
    },
    select: { id: true, phone: true, name: true },
  });
}

export const campaignInput = z.object({ audience: z.enum(AUDIENCES), body: z.string().trim().min(5).max(500) });

export async function previewCampaign(actor: Actor, input: z.input<typeof campaignInput>) {
  authorize(actor, "salon.manage");
  const data = campaignInput.parse(input);
  return db.forContext(actor.ctx, async (tx) => {
    const list = await recipients(tx, data.audience);
    const settings = await tx.messagingSettings.findUnique({ where: { tenantId: actor.ctx.tenantId } });
    const sample = fill(data.body, { name: list[0]?.name ?? "" }) + optOutLine(list[0]?.id ?? "00000000-0000-0000-0000-000000000000");
    const segments = list.reduce((n, c) => n + smsSegments(fill(data.body, { name: c.name }) + optOutLine(c.id)).segments, 0);
    const usage = await platformUsage(tx, actor.ctx.tenantId);
    return {
      recipients: list.length,
      sample,
      ...smsSegments(sample),
      totalSegments: segments,
      costCents: segments * (settings?.centsPerSegment ?? 100),
      overCap: !settings?.provider && usage.used + segments > usage.cap,
    };
  });
}

export async function sendCampaign(actor: Actor, input: z.input<typeof campaignInput>): Promise<number> {
  authorize(actor, "salon.manage");
  const data = campaignInput.parse(input);
  if (!(await allow(`campaign:${actor.ctx.tenantId}`, 3, 86400))) throw new DomainError("tooMany");
  const minute = minutesInto(colomboDate(), new Date());
  const today = colomboDate();
  const sendAfter =
    minute >= MARKETING_FROM && minute < MARKETING_TO
      ? new Date()
      : atMinutes(minute < MARKETING_FROM ? today : colomboDate(new Date(Date.now() + 86_400_000)), MARKETING_FROM);
  return db.forContext(actor.ctx, async (tx) => {
    await requireFeature(tx, actor.ctx.tenantId, "marketing");
    const list = await recipients(tx, data.audience);
    for (const c of list) {
      await queueMessage(tx, actor.ctx.tenantId, { kind: "campaign", to: c.phone!, body: fill(data.body, { name: c.name }) + optOutLine(c.id), sendAfter });
    }
    await audit(tx, actor.ctx, "campaign.sent", "Campaign", actor.ctx.tenantId, { audience: data.audience, count: list.length, body: data.body });
    return list.length;
  });
}

/** Returns the salon's name when the link is genuine. */
export async function optOut(token: string): Promise<string | null> {
  const [id] = token.split(".");
  if (!id || !z.uuid().safeParse(id).success || !safeEqual(token, optOutToken(id))) return null;
  return (await system.optOut(id))[0]?.name ?? null;
}

