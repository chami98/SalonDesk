import { randomInt } from "node:crypto";
import { describe, expect, it } from "vitest";
import { db, identityDb } from "@/db";
import { feedbackPage, followUps, ratingPage, ratingToken, saveFollowUps, submitRating } from "@/domain/feedback";
import { runOp } from "@/domain/ops";
import { addDays, atMinutes, colomboDate } from "@/lib/time";
import { uuidv7 } from "@/lib/uuid";
import { newSalon } from "./helpers";

type Salon = Awaited<ReturnType<typeof newSalon>>;

const settings = { askRating: true, googleReviewUrl: "", rebookAfterDays: 30, birthday: true, dailySummary: true };

async function visit(salon: Salon, phone: string, daysAgo = 0) {
  const branch = await db.forContext(salon.ctx, (tx) => tx.branch.findFirstOrThrow());
  const id = uuidv7();
  const at = new Date(Date.now() - daysAgo * 86_400_000).toISOString();
  const r = await runOp(salon, {
    opId: uuidv7(), type: "bill.create",
    payload: {
      id, branchId: branch.id, number: `F-${id.slice(-6).toUpperCase()}`, createdAt: at, customer: { id: uuidv7(), name: "Mala", phone },
      lines: [{ kind: "service", refId: uuidv7(), name: "Cut", staffId: null, qty: 1, unitCents: 100_000 }],
      discount: null, taxes: [], taxInclusive: true, tipCents: 0, payments: [{ id: uuidv7(), method: "CASH", amountCents: 100_000 }],
    },
  });
  expect(r.ok ? "" : r.error).toBe("");
  return id;
}
const logged = (salon: Salon, kind: string) => db.forContext(salon.ctx, (tx) => tx.messageLog.findMany({ where: { kind } }));

describe("follow-ups", () => {
  it("asks once, takes one rating per visit, and stays private to the salon", async () => {
    const salon = await newSalon("Stars");
    const other = await newSalon("Moon");
    await saveFollowUps(salon, settings);
    const billId = await visit(salon, "+94772223334");
    const [asked] = await logged(salon, "feedback_request");
    const token = asked!.body.split("/r/")[1]!.trim();
    expect(token).toBe(ratingToken(salon.ctx.tenantId, billId));

    expect(await ratingPage(token)).toMatchObject({ given: false });
    expect(await ratingPage(ratingToken(other.ctx.tenantId, billId))).toBeNull();
    await submitRating(token, { rating: 2, comment: "Long wait" }, "t");
    await expect(submitRating(token, { rating: 5, comment: "" }, "t")).rejects.toThrow("duplicate");
    expect((await feedbackPage(salon)).list).toMatchObject([{ rating: 2, comment: "Long wait" }]);
    expect((await feedbackPage(other)).count).toBe(0);
  });

  it("nudges only people who agreed, and sends the summary once", { timeout: 30_000 }, async () => {
    const salon = await newSalon("Back");
    // The summary goes to the owner's phone.
    await identityDb.user.update({ where: { id: salon.user.id }, data: { phoneNumber: `+9477${randomInt(1_000_000, 9_999_999)}` } });
    await saveFollowUps(salon, settings);
    await visit(salon, "+94772223335", 30);
    await visit(salon, "+94772223336", 30);
    await db.forContext(salon.ctx, (tx) => tx.customer.updateMany({ where: { phone: "+94772223335" }, data: { consentAt: new Date() } }));

    const noon = atMinutes(colomboDate(), 12 * 60);
    await followUps(noon);
    await followUps(noon);
    expect((await logged(salon, "rebooking")).map((m) => m.recipient)).toEqual(["+94772223335"]);
    expect((await logged(salon, "rebooking"))[0]!.body).toContain("/u/");

    // Ten days on, someone whose birthday it is.
    const later = addDays(colomboDate(), 10);
    await db.forContext(salon.ctx, (tx) => tx.customer.updateMany({ where: { phone: "+94772223335" }, data: { birthday: later.slice(5) } }));
    await followUps(atMinutes(later, 22 * 60));
    expect(await logged(salon, "birthday")).toHaveLength(0);
    await followUps(atMinutes(later, 12 * 60));
    expect(await logged(salon, "birthday")).toHaveLength(1);
    // The owner has a phone, so the evening summary reaches them once.
    expect(await logged(salon, "daily_summary")).toHaveLength(1);
  });
});
