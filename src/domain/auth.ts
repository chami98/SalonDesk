import { randomInt } from "node:crypto";
import { APIError, betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { emailOTP, phoneNumber } from "better-auth/plugins";
import { authAdapterClient, identityDb } from "@/db";
import { allow } from "@/db/throttle";
import { hmac, safeEqual } from "@/lib/crypto";
import { toLkMobile } from "@/lib/phone";
import { email, sms } from "@/providers/messaging";

const OTP_TTL_SECONDS = 300;
const OTP_ATTEMPTS = 3;
const FRESH_MS = 24 * 60 * 60 * 1000;

/** What a session may call before it has passed the second (TOTP) step. */
const ALLOWED_BEFORE_MFA = new Set([
  "/get-session",
  "/sign-out",
  "/email-otp/send-verification-otp",
  "/sign-in/email-otp",
  "/phone-number/send-otp",
  "/phone-number/verify",
]);

async function sendPhoneCode(to: string, code: string) {
  const data = {
    codeHash: hmac(`${to}:${code}`),
    attempts: 0,
    expiresAt: new Date(Date.now() + OTP_TTL_SECONDS * 1000),
  };
  await identityDb.phoneOtp.upsert({ where: { phoneNumber: to }, create: { phoneNumber: to, ...data }, update: data });
  await sms.send(to, `Your code is ${code}. It expires in 5 minutes.`);
}

async function verifyPhoneCode(to: string, code: string): Promise<boolean> {
  // Count the attempt first, so parallel guesses cannot exceed the limit.
  const counted = await identityDb.phoneOtp.updateMany({
    where: { phoneNumber: to, attempts: { lt: OTP_ATTEMPTS }, expiresAt: { gt: new Date() } },
    data: { attempts: { increment: 1 } },
  });
  if (counted.count !== 1) return false;
  const row = await identityDb.phoneOtp.findUnique({ where: { phoneNumber: to } });
  if (!row || !safeEqual(row.codeHash, hmac(`${to}:${code}`))) return false;
  const consumed = await identityDb.phoneOtp.deleteMany({ where: { phoneNumber: to, codeHash: row.codeHash } });
  return consumed.count === 1;
}

export const auth = betterAuth({
  database: prismaAdapter(authAdapterClient, { provider: "postgresql" }),
  advanced: { database: { generateId: "uuid" } },
  user: {
    additionalFields: {
      isPlatformAdmin: { type: "boolean", defaultValue: false, input: false },
      totpEnabled: { type: "boolean", defaultValue: false, input: false },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    additionalFields: { mfaVerifiedAt: { type: "date", required: false, input: false } },
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 100,
    // Per IP. Generous on purpose: salon Wi-Fi and mobile carriers put many people
    // behind one address. Each number and each code has its own tight limit.
    customRules: {
      "/email-otp/send-verification-otp": { window: 3600, max: 30 },
      "/phone-number/send-otp": { window: 3600, max: 30 },
      "/sign-in/email-otp": { window: 60, max: 20 },
      "/phone-number/verify": { window: 60, max: 20 },
      "/email-otp/request-email-change": { window: 3600, max: 10 },
      "/email-otp/change-email": { window: 60, max: 10 },
    },
  },
  disabledPaths: [
    "/phone-number/request-password-reset",
    "/phone-number/reset-password",
    "/sign-in/phone-number",
  ],
  databaseHooks: {
    verification: {
      create: {
        // The phone plugin stores codes in plain text. We verify against our own
        // HMAC (PhoneOtp), so its copy is blanked.
        before: async (v) =>
          v.identifier.startsWith("+") ? { data: { ...v, value: "redacted:0" } } : { data: v },
      },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      const body = ctx.body as
        | { email?: string; newEmail?: string; phoneNumber?: string; updatePhoneNumber?: boolean; type?: string }
        | undefined;

      const session = await getSessionFromCtx(ctx);
      if (session?.user.totpEnabled && !session.session.mfaVerifiedAt) {
        if (!ALLOWED_BEFORE_MFA.has(ctx.path) || body?.updatePhoneNumber) {
          throw new APIError("FORBIDDEN", { message: "Second step required" });
        }
      }

      // Adding a sign-in method can take over an account, so it needs a recent sign-in.
      const linking = ctx.path.startsWith("/email-otp/") && ctx.path.includes("change") || body?.updatePhoneNumber;
      if (linking && (!session || Date.now() - new Date(session.session.createdAt).getTime() > FRESH_MS)) {
        throw new APIError("FORBIDDEN", { message: "Sign in again first", code: "NOT_FRESH" });
      }

      // Per-recipient limit, checked before anything is sent.
      const sending =
        ctx.path === "/email-otp/send-verification-otp"
          ? body?.email?.toLowerCase()
          : ctx.path === "/phone-number/send-otp"
            ? body?.phoneNumber
            : ctx.path === "/email-otp/request-email-change"
              ? body?.newEmail?.toLowerCase()
              : undefined;
      if (sending && !(await allow(`otp:${sending}`, 3, 600))) {
        throw new APIError("TOO_MANY_REQUESTS", { message: "Too many codes requested" });
      }
      if (ctx.path === "/email-otp/send-verification-otp" && body?.type !== "sign-in") {
        throw new APIError("BAD_REQUEST", { message: "Unsupported code type" });
      }
    }),
  },
  plugins: [
    emailOTP({
      otpLength: 6,
      expiresIn: OTP_TTL_SECONDS,
      allowedAttempts: OTP_ATTEMPTS,
      storeOTP: "hashed",
      changeEmail: { enabled: true },
      sendVerificationOTP: async ({ email: to, otp }) => {
        await email.send(to, "Your sign-in code", `Your sign-in code is ${otp}. It expires in 5 minutes.`);
      },
    }),
    phoneNumber({
      otpLength: 6,
      expiresIn: OTP_TTL_SECONDS,
      phoneNumberValidator: (p) => toLkMobile(p) === p,
      sendOTP: async ({ phoneNumber: to }) => {
        // Use our own code so only its HMAC is ever stored.
        await sendPhoneCode(to, String(randomInt(0, 1_000_000)).padStart(6, "0"));
      },
      verifyOTP: async ({ phoneNumber: to, code }) => verifyPhoneCode(to, code),
      signUpOnVerification: {
        getTempEmail: (p) => `${p.slice(1)}@phone.invalid`,
        getTempName: () => "",
      },
    }),
    nextCookies(),
  ],
});
