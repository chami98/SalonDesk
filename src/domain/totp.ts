import { randomBytes } from "node:crypto";
import * as OTPAuth from "otpauth";
import { identityDb } from "@/db";
import { allow } from "@/db/throttle";
import { brand } from "@/config/brand";
import { decrypt, encrypt, hmac } from "@/lib/crypto";

const PERIOD = 30;

function totpFor(secret: string, label: string): OTPAuth.TOTP {
  return new OTPAuth.TOTP({
    issuer: brand.name,
    label,
    period: PERIOD,
    digits: 6,
    secret: OTPAuth.Secret.fromBase32(secret),
  });
}

/** Creates an unconfirmed secret. It does nothing until confirmed with a code. */
export async function startTotp(userId: string, label: string) {
  const existing = await identityDb.userTotp.findUnique({ where: { userId } });
  if (existing?.confirmedAt) return null;
  const secret = new OTPAuth.Secret({ size: 20 }).base32;
  const data = { secretEnc: encrypt(secret), confirmedAt: null, lastUsedStep: null, backupHashes: [] };
  await identityDb.userTotp.upsert({ where: { userId }, create: { userId, ...data }, update: data });
  return { secret, uri: totpFor(secret, label).toString() };
}

/** Accepts a current authenticator code (once) or an unused backup code. */
async function checkCode(userId: string, code: string): Promise<boolean> {
  if (!(await allow(`totp:${userId}`, 5, 300))) return false;
  const row = await identityDb.userTotp.findUnique({ where: { userId } });
  if (!row) return false;
  const token = code.replace(/\s/g, "").toLowerCase();

  const delta = totpFor(decrypt(row.secretEnc), "").validate({ token, window: 1 });
  if (delta !== null) {
    const step = Math.floor(Date.now() / 1000 / PERIOD) + delta;
    // The conditional update makes each code single-use, even under concurrency.
    const used = await identityDb.userTotp.updateMany({
      where: { userId, OR: [{ lastUsedStep: null }, { lastUsedStep: { lt: step } }] },
      data: { lastUsedStep: step },
    });
    return used.count === 1;
  }

  const hashed = hmac(token);
  if (!row.confirmedAt || !row.backupHashes.includes(hashed)) return false;
  const used = await identityDb.userTotp.updateMany({
    where: { userId, backupHashes: { has: hashed } },
    data: { backupHashes: row.backupHashes.filter((h) => h !== hashed) },
  });
  return used.count === 1;
}

/** Turns 2FA on and returns one-time backup codes. */
export async function confirmTotp(userId: string, sessionId: string, code: string) {
  if (!(await checkCode(userId, code))) return null;
  const backupCodes = Array.from({ length: 8 }, () => randomBytes(5).toString("hex"));
  await identityDb.userTotp.update({
    where: { userId },
    data: { confirmedAt: new Date(), backupHashes: backupCodes.map(hmac) },
  });
  await identityDb.user.update({ where: { id: userId }, data: { totpEnabled: true } });
  // Other sessions have not passed the second step, so they are asked for it.
  await identityDb.session.update({ where: { id: sessionId }, data: { mfaVerifiedAt: new Date() } });
  return backupCodes;
}

export async function verifyTotpForSession(userId: string, sessionId: string, code: string) {
  if (!(await checkCode(userId, code))) return false;
  await identityDb.session.update({ where: { id: sessionId }, data: { mfaVerifiedAt: new Date() } });
  return true;
}

export async function disableTotp(userId: string, code: string) {
  if (!(await checkCode(userId, code))) return false;
  await identityDb.userTotp.delete({ where: { userId } });
  await identityDb.user.update({ where: { id: userId }, data: { totpEnabled: false } });
  return true;
}
