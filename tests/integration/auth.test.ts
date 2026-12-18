import { randomInt, randomUUID } from "node:crypto";
import * as OTPAuth from "otpauth";
import { describe, expect, it } from "vitest";
import { identityDb } from "@/db";
import { prisma } from "@/db/client";
import { auth } from "@/domain/auth";
import { confirmTotp, startTotp, verifyTotpForSession } from "@/domain/totp";

const origin = process.env.BETTER_AUTH_URL ?? "http://localhost:3100";

/** A separate client: its own IP (for rate limits) and cookie jar. */
function client() {
  const ip = `10.${randomInt(255)}.${randomInt(255)}.${randomInt(255)}`;
  const jar = new Map<string, string>();
  return {
    async call(path: string, body?: object) {
      const res = await auth.handler(
        new Request(`${origin}/api/auth${path}`, {
          method: body ? "POST" : "GET",
          headers: {
            origin,
            "content-type": "application/json",
            "x-forwarded-for": ip,
            cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "),
          },
          body: body ? JSON.stringify(body) : undefined,
        }),
      );
      for (const c of res.headers.getSetCookie()) {
        const [pair = ""] = c.split(";");
        const at = pair.indexOf("=");
        jar.set(pair.slice(0, at), pair.slice(at + 1));
      }
      return { status: res.status, body: await res.json().catch(() => null) };
    },
  };
}

async function lastCode(recipient: string) {
  const m = await identityDb.devMessage.findFirstOrThrow({ where: { recipient }, orderBy: { createdAt: "desc" } });
  return /\b\d{6}\b/.exec(m.body)?.[0] ?? "";
}

const newEmail = () => `${randomUUID()}@test.invalid`;
const newPhone = () => `+9477${String(randomInt(0, 10_000_000)).padStart(7, "0")}`;
const wrong = (code: string) => (code === "000000" ? "111111" : "000000");

async function signInByEmail(c: ReturnType<typeof client>, email: string) {
  await c.call("/email-otp/send-verification-otp", { email, type: "sign-in" });
  return c.call("/sign-in/email-otp", { email, otp: await lastCode(email) });
}

describe("email code", () => {
  it("signs in, storing only a hash of the code", async () => {
    const c = client();
    const email = newEmail();
    expect((await c.call("/email-otp/send-verification-otp", { email, type: "sign-in" })).status).toBe(200);
    const code = await lastCode(email);
    const stored = await prisma.verification.findMany({ where: { identifier: { contains: email } } });
    expect(stored.length).toBeGreaterThan(0);
    expect(stored.every((v) => !v.value.startsWith(code))).toBe(true);
    expect((await c.call("/sign-in/email-otp", { email, otp: code })).status).toBe(200);
    expect((await c.call("/get-session")).body.user.email).toBe(email);
  });
});

describe("phone code", () => {
  it("signs in, with no plain-text copy of the code", async () => {
    const c = client();
    const phoneNumber = newPhone();
    expect((await c.call("/phone-number/send-otp", { phoneNumber })).status).toBe(200);
    const code = await lastCode(phoneNumber);
    const copies = await prisma.verification.findMany({ where: { identifier: { startsWith: phoneNumber } } });
    expect(copies.every((v) => v.value === "redacted:0")).toBe(true);
    const row = await identityDb.phoneOtp.findUniqueOrThrow({ where: { phoneNumber } });
    expect(row.codeHash).not.toContain(code);
    expect((await c.call("/phone-number/verify", { phoneNumber, code })).status).toBe(200);
    expect((await c.call("/get-session")).body.user.phoneNumber).toBe(phoneNumber);
    // Single use.
    expect((await client().call("/phone-number/verify", { phoneNumber, code })).status).not.toBe(200);
  });

  it("locks the code after three wrong guesses", async () => {
    const c = client();
    const phoneNumber = newPhone();
    await c.call("/phone-number/send-otp", { phoneNumber });
    const code = await lastCode(phoneNumber);
    for (let i = 0; i < 3; i++) await c.call("/phone-number/verify", { phoneNumber, code: wrong(code) });
    expect((await c.call("/phone-number/verify", { phoneNumber, code })).status).not.toBe(200);
  });

  it("refuses numbers outside Sri Lanka", async () => {
    const res = await client().call("/phone-number/send-otp", { phoneNumber: "+447700900123" });
    expect(res.status).toBe(400);
    expect(await identityDb.devMessage.count({ where: { recipient: "+447700900123" } })).toBe(0);
  });

  it("limits codes per number, even from different addresses", async () => {
    const phoneNumber = newPhone();
    for (let i = 0; i < 3; i++) await client().call("/phone-number/send-otp", { phoneNumber });
    expect((await client().call("/phone-number/send-otp", { phoneNumber })).status).toBe(429);
    expect(await identityDb.devMessage.count({ where: { recipient: phoneNumber } })).toBe(3);
  });
});

it("has no password routes", async () => {
  expect((await client().call("/sign-in/phone-number", { phoneNumber: newPhone(), password: "x" })).status).toBe(404);
  expect((await client().call("/sign-up/email", { email: newEmail(), password: "password123", name: "x" })).status).not.toBe(200);
});

describe("two-step verification", () => {
  it("is required after a code sign-in, and codes cannot be replayed", async () => {
    const email = newEmail();
    const first = client();
    await signInByEmail(first, email);
    const session1 = (await first.call("/get-session")).body;

    const started = await startTotp(session1.user.id, email);
    if (!started) throw new Error("not started");
    const app = new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(started.secret) });
    const now = Date.now();
    const backups = await confirmTotp(session1.user.id, session1.session.id, app.generate({ timestamp: now - 30_000 }));
    expect(backups).toHaveLength(8);

    const second = client();
    expect((await signInByEmail(second, email)).status).toBe(200);
    const session2 = (await second.call("/get-session")).body;
    expect(session2.session.mfaVerifiedAt ?? null).toBeNull();
    expect((await second.call("/update-user", { name: "attacker" })).status).toBe(403);
    expect((await second.call("/list-sessions")).status).toBe(403);

    const { user, session } = session2;
    expect(await verifyTotpForSession(user.id, session.id, app.generate({ timestamp: now - 30_000 }))).toBe(false);
    expect(await verifyTotpForSession(user.id, session.id, app.generate({ timestamp: now }))).toBe(true);
    expect((await second.call("/update-user", { name: "me" })).status).toBe(200);

    const backup = backups?.[0] ?? "";
    expect(await verifyTotpForSession(user.id, session.id, backup)).toBe(true);
    expect(await verifyTotpForSession(user.id, session.id, backup)).toBe(false);
  });
});

describe("adding a sign-in method", () => {
  it("puts a phone number and an email on one account", async () => {
    const c = client();
    const email = newEmail();
    await signInByEmail(c, email);
    const id = (await c.call("/get-session")).body.user.id;

    const phoneNumber = newPhone();
    await c.call("/phone-number/send-otp", { phoneNumber });
    const res = await c.call("/phone-number/verify", { phoneNumber, code: await lastCode(phoneNumber), updatePhoneNumber: true });
    expect(res.status).toBe(200);

    const byPhone = client();
    await byPhone.call("/phone-number/send-otp", { phoneNumber });
    await byPhone.call("/phone-number/verify", { phoneNumber, code: await lastCode(phoneNumber) });
    expect((await byPhone.call("/get-session")).body.user.id).toBe(id);

    const added = newEmail();
    expect((await byPhone.call("/email-otp/request-email-change", { newEmail: added })).status).toBe(200);
    expect((await byPhone.call("/email-otp/change-email", { newEmail: added, otp: await lastCode(added) })).status).toBe(200);
    expect((await byPhone.call("/get-session")).body.user.email).toBe(added);
  });

  it("needs a recent sign-in", async () => {
    const c = client();
    await signInByEmail(c, newEmail());
    const { session } = (await c.call("/get-session")).body;
    await identityDb.session.update({ where: { id: session.id }, data: { createdAt: new Date(Date.now() - 2 * 86_400_000) } });
    const res = await c.call("/email-otp/request-email-change", { newEmail: newEmail() });
    expect(res.status).toBe(403);
  });
});
