import { beforeAll, describe, expect, it } from "vitest";
import { db, identityDb } from "@/db";
import { applyTemplate } from "@/domain/catalog";
import { connectSms, deliver, optOut, optOutToken, previewCampaign, processDue, queueFromTemplate, queueMessage, saveTemplate, saveWhatsApp, sendCampaign } from "@/domain/messaging";
import { uuidv7 } from "@/lib/uuid";
import { newSalon } from "./helpers";

let salon: Awaited<ReturnType<typeof newSalon>>;
let other: Awaited<ReturnType<typeof newSalon>>;
const phone = () => `+9471${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
const sentTo = (recipient: string) => identityDb.devMessage.findMany({ where: { recipient } });

async function customer(consent: boolean, name = "Nimal") {
  const id = uuidv7();
  const number = phone();
  await db.forContext(salon.ctx, (tx) =>
    tx.customer.create({ data: { id, tenantId: salon.ctx.tenantId, name, phone: number, consentAt: consent ? new Date() : null } }),
  );
  return { id, number };
}
const message = (id: string) => db.forContext(salon.ctx, (tx) => tx.messageLog.findUniqueOrThrow({ where: { id } }));

beforeAll(async () => {
  salon = await newSalon("Texts");
  other = await newSalon("Others");
  await applyTemplate(salon, "gents");
});

describe("sending", () => {
  it("sends each queued message once", async () => {
    const to = phone();
    const id = await db.forContext(salon.ctx, (tx) => queueMessage(tx, salon.ctx.tenantId, { kind: "test", to, body: "hi" }));
    await Promise.all([deliver(salon.ctx.tenantId, id), deliver(salon.ctx.tenantId, id), processDue()]);
    expect(await sentTo(to)).toHaveLength(1);
    expect(await message(id)).toMatchObject({ status: "SENT", via: "platform" });
  });

  it("stops at the platform's monthly cap", async () => {
    process.env.PLATFORM_SMS_MONTHLY_CAP = "0";
    const to = phone();
    const id = await db.forContext(salon.ctx, (tx) => queueMessage(tx, salon.ctx.tenantId, { kind: "test", to, body: "hi" }));
    await deliver(salon.ctx.tenantId, id);
    delete process.env.PLATFORM_SMS_MONTHLY_CAP;
    expect(await message(id)).toMatchObject({ status: "FAILED", error: "cap" });
    expect(await sentTo(to)).toHaveLength(0);
  });

  it("reminds once, using the salon's own wording", async () => {
    await saveTemplate(salon, { kind: "booking_reminder", language: "en", body: "See you {name} at {time}" });
    const c = await customer(false, "Sunil");
    const branch = await db.forContext(salon.ctx, (tx) => tx.branch.findFirstOrThrow());
    await db.forContext(salon.ctx, (tx) =>
      tx.booking.create({
        data: { tenantId: salon.ctx.tenantId, branchId: branch.id, customerId: c.id, startsAt: new Date(Date.now() + 3_600_000), endsAt: new Date(Date.now() + 5_400_000) },
      }),
    );
    await processDue();
    await processDue();
    const sent = await sentTo(c.number);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.body).toContain("See you Sunil at");
  });
});

describe("a salon's own SMS account", () => {
  const input = { provider: "textlk" as const, senderId: "MySalon", userId: "" };

  it("is saved only after a test message works, and the key is never stored in the clear", async () => {
    await expect(connectSms(salon, { ...input, apiKey: "wrong", testPhone: "0771234567" })).rejects.toThrow("invalid");
    await expect(connectSms({ ...salon, role: "MANAGER" }, { ...input, apiKey: "good-key", testPhone: "0771234567" })).rejects.toThrow("forbidden");
    await connectSms(salon, { ...input, apiKey: "good-key", testPhone: "0771234567" });
    const stored = await db.forContext(salon.ctx, (tx) => tx.messagingSettings.findUniqueOrThrow({ where: { tenantId: salon.ctx.tenantId } }));
    expect(stored.secret).not.toContain("good-key");
    expect(await db.forContext(other.ctx, (tx) => tx.messagingSettings.findMany())).toEqual([]);
    expect(await db.forContext(other.ctx, (tx) => tx.messageLog.findMany())).toEqual([]);
  });
});

describe("marketing", () => {
  it("reaches only people who consented, with a working opt-out", async () => {
    const yes = await customer(true);
    const no = await customer(false);
    const preview = await previewCampaign(salon, { audience: "all", body: "Hello {name}, 10% off" });
    expect(preview.recipients).toBe(1);
    expect(preview.sample).toMatch(/Hello Nimal.*\nStop: http/s);
    expect(preview.costCents).toBe(preview.totalSegments * 100);

    expect(await sendCampaign(salon, { audience: "all", body: "Hello {name}" })).toBe(1);
    const queued = await db.forContext(salon.ctx, (tx) => tx.messageLog.findMany({ where: { kind: "campaign" } }));
    expect(queued.map((m) => m.recipient)).toEqual([yes.number]);
    expect(queued[0]!.recipient).not.toBe(no.number);

    expect(await optOut(`${yes.id}.0000000000000000`)).toBeNull();
    expect(await optOut(optOutToken(yes.id))).toBe("Texts");
    expect((await previewCampaign(salon, { audience: "all", body: "Hello again" })).recipients).toBe(0);
  });
});

describe("WhatsApp", () => {
  it("is tried first, with SMS when it fails", async () => {
    const shop = await newSalon("Chat");
    const send = async (kind: "receipt" | "campaign") => {
      const to = phone();
      const id = await db.forContext(shop.ctx, (tx) =>
        kind === "receipt"
          ? queueFromTemplate(tx, shop.ctx.tenantId, "receipt", to, { salon: "Chat", bill: "1", total: "Rs 5", balance: "Rs 0" })
          : queueMessage(tx, shop.ctx.tenantId, { kind, to, body: "offer" }),
      );
      await deliver(shop.ctx.tenantId, id);
      return (await sentTo(to)).map((m) => m.channel);
    };
    const templates = { receipt: "receipt_v1", booking_confirmation: "", booking_reminder: "", deposit_received: "" };
    await saveWhatsApp(shop, { phoneNumberId: "123456", token: "good", templates });
    expect(await send("receipt")).toEqual(["whatsapp"]);
    expect(await send("campaign")).toEqual(["sms"]);
    await saveWhatsApp(shop, { phoneNumberId: "123456", token: "wrong", templates });
    expect(await send("receipt")).toEqual(["sms"]);
  });
});
