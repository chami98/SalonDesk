"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ZodError } from "zod";
import { DomainError, type ErrorCode } from "@/domain/errors";
import * as pub from "@/domain/public";

async function clientIp() {
  return (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

type Result<T> = { ok: true; value: T } | { ok: false; error: ErrorCode };

async function attempt<T>(work: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, value: await work() };
  } catch (e) {
    if (e instanceof DomainError) return { ok: false, error: e.code };
    if (e instanceof ZodError) return { ok: false, error: "invalid" };
    throw e;
  }
}

// Unauthenticated endpoints: every argument is untrusted and validated below.
export async function getSlots(slug: string, q: Parameters<typeof pub.publicSlots>[1]) {
  const ip = await clientIp();
  return attempt(() => pub.publicSlots(String(slug), q, ip));
}
export async function sendBookingCode(slug: string, phone: string) {
  const ip = await clientIp();
  return attempt(() => pub.requestBookingCode(String(slug), String(phone).slice(0, 20), ip));
}
export async function confirm(slug: string, input: Parameters<typeof pub.confirmBooking>[1]) {
  return attempt(() => pub.confirmBooking(String(slug), input));
}
export async function getManagedSlots(token: string, date: string) {
  return attempt(() => pub.managedSlots(String(token), String(date)));
}
export async function reschedule(token: string, date: string, start: number) {
  return attempt(() => pub.rescheduleByToken(String(token), String(date), Number(start)));
}
export async function cancel(token: string) {
  const result = await attempt(() => pub.cancelByToken(String(token)));
  if (result.ok) redirect(`/b/${encodeURIComponent(token)}`);
  return result;
}
