import { z } from "zod";
import { db, system, type TenantContext, type Tx } from "@/db";
import { allow } from "@/db/throttle";
import { hmac, safeEqual } from "@/lib/crypto";
import { addDays, atMinutes, colomboDate, minutesInto } from "@/lib/time";
import { entitlements } from "./entitlements";
import { DomainError } from "./errors";
import { optOutLine, queueFromTemplate } from "./messaging";
import { formatLkr } from "./money";
import { authorize, type Actor } from "./permissions";

const SEND_FROM = 9 * 60;
const SEND_UNTIL = 19 * 60;
const SUMMARY_FROM = 21 * 60;
const NOBODY = "00000000-0000-0000-0000-000000000000";
const contextFor = (tenantId: string): TenantContext => ({ userId: NOBODY, tenantId, branchIds: "*" });

// ---- The customer's link ------------------------------------------------------

const pack = (id: string) => Buffer.from(id.replaceAll("-", ""), "hex").toString("base64url");
function unpack(text: string) {
  const hex = Buffer.from(text, "base64url").toString("hex");
  return /^[0-9a-f]{32}$/.test(hex) ? hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5") : null;
}
export const ratingToken = (tenantId: string, billId: string) =>
  `${pack(tenantId)}.${pack(billId)}.${hmac(`rate:${tenantId}:${billId}`).slice(0, 16)}`;

function readToken(token: string) {
  const [a, b] = token.split(".");
  const tenantId = unpack(a ?? "");
  const billId = unpack(b ?? "");
  return tenantId && billId && safeEqual(token, ratingToken(tenantId, billId)) ? { tenantId, billId } : null;
}

/** Queued once, a couple of hours after the visit, inside daytime. */
export async function askForRating(tx: Tx, tenantId: string, billId: string) {
  const s = await tx.followUpSettings.findUnique({ where: { tenantId } });
  if (!s?.askRating) return;
  const bill = await tx.bill.findUnique({ where: { id: billId }, include: { customer: true, tenant: true } });
  if (!bill?.customer?.phone || bill.status !== "PAID") return;
  const link = `${process.env.BETTER_AUTH_URL}/r/${ratingToken(tenantId, billId)}`;
  if (await tx.messageLog.count({ where: { kind: "feedback_request", body: { contains: link } } })) return;

  const later = new Date(Date.now() + 2 * 3_600_000);
  const date = colomboDate(later);
  const minute = minutesInto(date, later);
  const sendAfter = minute < SEND_FROM ? atMinutes(date, SEND_FROM) : minute > SEND_UNTIL ? atMinutes(addDays(date, 1), SEND_FROM) : later;
  const id = await queueFromTemplate(tx, tenantId, "feedback_request", bill.customer.phone, { salon: bill.tenant.name, link });
  await tx.messageLog.update({ where: { id }, data: { sendAfter } });
}

export async function ratingPage(token: string) {
  const found = readToken(token);
  if (!found) return null;
  return db.forContext(contextFor(found.tenantId), async (tx) => {
    const bill = await tx.bill.findUnique({ where: { id: found.billId }, include: { tenant: true } });
    if (!bill || bill.status === "VOID") return null;
    const s = await tx.followUpSettings.findUnique({ where: { tenantId: found.tenantId } });
    const given = await tx.feedback.findUnique({ where: { billId: found.billId } });
    // Everyone is offered the review link, happy or not: hiding it from unhappy
    // customers is against Google's review policy.
    return { salon: bill.tenant.name, given: Boolean(given), reviewUrl: s?.googleReviewUrl ?? null };
  });
}

export async function submitRating(token: string, input: { rating: number; comment: string }, ip: string) {
  const data = z.object({ rating: z.number().int().min(1).max(5), comment: z.string().trim().max(1000) }).parse(input);
  if (!(await allow(`rate:${ip}`, 20, 3600))) throw new DomainError("tooMany");
  const found = readToken(token);
  if (!found) throw new DomainError("notFound");
  await db.forContext(contextFor(found.tenantId), async (tx) => {
    const bill = await tx.bill.findUnique({ where: { id: found.billId } });
    if (!bill || bill.status === "VOID") throw new DomainError("notFound");
    if (await tx.feedback.findUnique({ where: { billId: found.billId } })) throw new DomainError("duplicate");
    await tx.feedback.create({ data: { ...data, billId: found.billId, tenantId: found.tenantId, branchId: bill.branchId } });
  });
}

// ---- The salon's side ---------------------------------------------------------

export async function feedbackPage(actor: Actor) {
  authorize(actor, "feedback.view");
  return db.forContext(actor.ctx, async (tx) => {
    const list = await tx.feedback.findMany({ orderBy: [{ handledAt: { sort: "asc", nulls: "first" } }, { createdAt: "desc" }], take: 100 });
    const bills = await tx.bill.findMany({ where: { id: { in: list.map((f) => f.billId) } }, include: { customer: true } });
    const all = await tx.feedback.aggregate({ _avg: { rating: true }, _count: true });
    return {
      average: all._avg.rating,
      count: all._count,
      list: list.map((f) => ({ ...f, bill: bills.find((b) => b.id === f.billId) })),
      settings: await tx.followUpSettings.findUnique({ where: { tenantId: actor.ctx.tenantId } }),
    };
  });
}

export async function markHandled(actor: Actor, billId: string) {
  authorize(actor, "feedback.view");
  await db.forContext(actor.ctx, (tx) => tx.feedback.updateMany({ where: { billId: z.uuid().parse(billId) }, data: { handledAt: new Date() } }));
}

export const followUpInput = z.object({
  askRating: z.boolean(),
  googleReviewUrl: z.union([z.literal(""), z.url({ protocol: /^https$/ }).max(300)]),
  rebookAfterDays: z.number().int().min(0).max(365),
  birthday: z.boolean(),
  dailySummary: z.boolean(),
});

export async function saveFollowUps(actor: Actor, input: z.input<typeof followUpInput>) {
  authorize(actor, "salon.manage");
  const parsed = followUpInput.parse(input);
  const data = { ...parsed, googleReviewUrl: parsed.googleReviewUrl || null };
  const tenantId = actor.ctx.tenantId;
  await db.forContext(actor.ctx, (tx) => tx.followUpSettings.upsert({ where: { tenantId }, create: { tenantId, ...data }, update: data }));
}

// ---- Daily jobs ---------------------------------------------------------------

/** Rebooking and birthday texts: marketing, so only with consent, once a day. */
async function nudge(tx: Tx, tenantId: string, salon: { name: string; slug: string }, today: string, rebookAfterDays: number, birthday: boolean) {
  if (!(await entitlements(tx, tenantId)).features.includes("marketing")) return;
  const reachable = { phone: { not: null }, consentAt: { not: null }, optedOutAt: null, erasedAt: null } as const;
  const send = async (c: { id: string; name: string; phone: string | null }, kind: "rebooking" | "birthday") => {
    // At most one of these a week for anyone.
    const claimed = await tx.customer.updateMany({
      where: { id: c.id, OR: [{ nudgedOn: null }, { nudgedOn: { lt: new Date(addDays(today, -7)) } }] },
      data: { nudgedOn: new Date(today) },
    });
    if (!claimed.count) return;
    const id = await queueFromTemplate(tx, tenantId, kind, c.phone!, { salon: salon.name, name: c.name, link: `${process.env.BETTER_AUTH_URL}/${salon.slug}` });
    const message = await tx.messageLog.findUniqueOrThrow({ where: { id } });
    await tx.messageLog.update({ where: { id }, data: { body: message.body + optOutLine(c.id) } });
  };

  if (birthday) {
    for (const c of await tx.customer.findMany({ where: { ...reachable, birthday: today.slice(5) } })) await send(c, "birthday");
  }
  if (rebookAfterDays > 0) {
    const then = new Date(addDays(today, -rebookAfterDays));
    const due = await tx.customer.findMany({
      where: {
        ...reachable,
        bills: { some: { businessDate: then, status: { not: "VOID" } }, none: { businessDate: { gt: then }, status: { not: "VOID" } } },
        bookings: { none: { startsAt: { gte: new Date() }, status: { in: ["BOOKED", "CONFIRMED"] } } },
      },
    });
    for (const c of due) await send(c, "rebooking");
  }
}

async function summary(tx: Tx, tenantId: string, salon: string, phone: string, today: string) {
  const bills = await tx.bill.count({ where: { businessDate: new Date(today), status: { not: "VOID" } } });
  const taken = await tx.payment.aggregate({
    _sum: { amountCents: true },
    where: { businessDate: new Date(today), method: { in: ["CASH", "CARD", "BANK", "QR"] }, bill: { status: { not: "VOID" } } },
  });
  const prepaid = await tx.prepaidSale.aggregate({ _sum: { amountCents: true }, where: { paidDate: new Date(today), voidedAt: null } });
  const next = addDays(today, 1);
  const tomorrow = await tx.booking.count({
    where: { startsAt: { gte: atMinutes(next, 0), lt: atMinutes(addDays(today, 2), 0) }, status: { in: ["BOOKED", "CONFIRMED"] } },
  });
  await queueFromTemplate(tx, tenantId, "daily_summary", phone, {
    salon,
    bills: String(bills),
    total: formatLkr((taken._sum.amountCents ?? 0n) + (prepaid._sum.amountCents ?? 0n)),
    tomorrow: String(tomorrow),
  });
}

/** Safe to call often: each salon is claimed once a day for each job. */
export async function followUps(now = new Date()) {
  const today = colomboDate(now);
  const minute = minutesInto(today, now);
  for (const s of await system.followUpTenants(today)) {
    await db.forContext(contextFor(s.id), async (tx) => {
      const settings = await tx.followUpSettings.findUnique({ where: { tenantId: s.id } });
      if (!settings) return;
      const claim = async (field: "nudgedOn" | "summarySentOn") =>
        (await tx.followUpSettings.updateMany({
          where: { tenantId: s.id, OR: [{ [field]: null }, { [field]: { lt: new Date(today) } }] },
          data: { [field]: new Date(today) },
        })).count > 0;

      if ((settings.birthday || settings.rebookAfterDays > 0) && minute >= SEND_FROM && minute < SEND_UNTIL && (await claim("nudgedOn"))) {
        await nudge(tx, s.id, s, today, settings.rebookAfterDays, settings.birthday);
      }
      if (settings.dailySummary && s.owner_phone && minute >= SUMMARY_FROM && (await claim("summarySentOn"))) {
        await summary(tx, s.id, s.name, s.owner_phone, today);
      }
    });
  }
}
