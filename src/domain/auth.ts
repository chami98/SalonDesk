import { APIError, betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { emailOTP, phoneNumber } from "better-auth/plugins";
import { authAdapterClient, identityDb } from "@/db";
import { allow } from "@/db/throttle";
import { toLkMobile } from "@/lib/phone";
import { email, emailAvailable, smsAvailable } from "@/providers/messaging";
import { OTP_ATTEMPTS, OTP_TTL_SECONDS, sendCode, verifyCode } from "./otp";

const FRESH_MS = 24 * 60 * 60 * 1000;

const { GOOGLE_CLIENT_ID: googleId, GOOGLE_CLIENT_SECRET: googleSecret } = process.env;
/** The button is offered only when the keys are set. */
export const googleEnabled = Boolean(googleId && googleSecret);

/** What a session may call before it has passed the second (TOTP) step. */
const ALLOWED_BEFORE_MFA = new Set([
  "/get-session",
  "/sign-out",
  "/email-otp/send-verification-otp",
  "/sign-in/email-otp",
  "/phone-number/send-otp",
  "/phone-number/verify",
  "/sign-in/social",
  "/callback/:id",
]);

export const auth = betterAuth({
  database: prismaAdapter(authAdapterClient, { provider: "postgresql" }),
  advanced: { database: { generateId: "uuid" } },
  user: {
    additionalFields: {
      isPlatformAdmin: { type: "boolean", defaultValue: false, input: false },
      totpEnabled: { type: "boolean", defaultValue: false, input: false },
    },
  },
  // A Google account joins an existing user only when both emails are verified
  // (the library's default). Two-step verification still applies to the session.
  socialProviders: googleEnabled
    ? { google: { clientId: googleId!, clientSecret: googleSecret!, prompt: "select_account" } }
    : {},
  account: { encryptOAuthTokens: true },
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

      // The library reports success even when sending fails, so say so up front.
      if ((ctx.path === "/email-otp/send-verification-otp" || ctx.path === "/email-otp/request-email-change") && !emailAvailable()) {
        throw new APIError("BAD_REQUEST", { message: "Email codes are not available", code: "EMAIL_UNAVAILABLE" });
      }

      if (ctx.path === "/phone-number/send-otp" && !smsAvailable()) {
        throw new APIError("BAD_REQUEST", { message: "SMS codes are not available", code: "SMS_UNAVAILABLE" });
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
        await sendCode(to, to);
      },
      verifyOTP: async ({ phoneNumber: to, code }) => verifyCode(to, code),
      signUpOnVerification: {
        getTempEmail: (p) => `${p.slice(1)}@phone.invalid`,
        getTempName: () => "",
      },
    }),
    nextCookies(),
  ],
});
