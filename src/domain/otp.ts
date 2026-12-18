import { randomInt } from "node:crypto";
import { identityDb } from "@/db";
import { hmac, safeEqual } from "@/lib/crypto";
import { sms } from "@/providers/messaging";

export const OTP_TTL_SECONDS = 300;
export const OTP_ATTEMPTS = 3;

/**
 * Texts a 6-digit code. Only its HMAC is stored, under `key`, so a code made for
 * one purpose (sign-in, online booking) cannot be used for another.
 */
export async function sendCode(key: string, to: string, send: (body: string) => Promise<void> = (b) => sms.send(to, b)) {
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const data = { codeHash: hmac(`${key}:${code}`), attempts: 0, expiresAt: new Date(Date.now() + OTP_TTL_SECONDS * 1000) };
  await identityDb.phoneOtp.upsert({ where: { phoneNumber: key }, create: { phoneNumber: key, ...data }, update: data });
  await send(`Your code is ${code}. It expires in 5 minutes.`);
}

export async function verifyCode(key: string, code: string): Promise<boolean> {
  // Count the attempt first, so parallel guesses cannot exceed the limit.
  const counted = await identityDb.phoneOtp.updateMany({
    where: { phoneNumber: key, attempts: { lt: OTP_ATTEMPTS }, expiresAt: { gt: new Date() } },
    data: { attempts: { increment: 1 } },
  });
  if (counted.count !== 1) return false;
  const row = await identityDb.phoneOtp.findUnique({ where: { phoneNumber: key } });
  if (!row || !safeEqual(row.codeHash, hmac(`${key}:${code}`))) return false;
  const consumed = await identityDb.phoneOtp.deleteMany({ where: { phoneNumber: key, codeHash: row.codeHash } });
  return consumed.count === 1;
}
