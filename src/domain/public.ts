// The only path for visitors who are not signed in. It reads and writes on behalf
// of one salon, found by its address or a secret link, and returns only public fields.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { depositFor, requestDepositIfNeeded, submitSlip } from "./deposits";
import { closedOn } from "./special-days";
import { deliver, queueFromTemplate } from "./messaging";
import { db, type TenantContext, type Tx } from "@/db";
import { allow } from "@/db/throttle";
import type { ThemeName } from "@/config/themes";
import { busyIntervals, overlaps, forStaff } from "@/lib/booking-time";
import { freeSlots, type StaffDay } from "@/lib/availability";
import { toLkMobile } from "@/lib/phone";
import { addDays, atMinutes, colomboDate, minutesInto, timeLabel, weekdayOf } from "@/lib/time";
import { uuidv7 } from "@/lib/uuid";
import { createBooking, moveBooking, setBookingStatus } from "./bookings";
import { DomainError } from "./errors";
import { smsAvailable } from "@/providers/messaging";
import { sendCode, verifyCode } from "./otp";
import type { Actor } from "./permissions";

const NOBODY = "00000000-0000-0000-0000-000000000000";
export const HORIZON_DAYS = 60;
const LEAD_MIN = 30;
/** Customers may change or cancel online until this long before. */
export const CHANGE_CUTOFF_MIN = 120;

const contextFor = (tenantId: string): TenantContext => ({ userId: NOBODY, tenantId, branchIds: "*" });
/** Booking rules run as a receptionist would; nothing else is reachable from here. */
const desk = (tenantId: string): Actor => ({ ctx: contextFor(tenantId), role: "RECEPTIONIST" });

async function salonId(slug: string): Promise<string | null> {
  if (!/^[a-z0-9-]{1,60}$/.test(slug)) return null;
  const [row] = await db.anonymous((tx) => tx.$queryRaw<{ id: string | null }[]>`SELECT salon_id_by_slug(${slug})::text AS id`);
  return row?.id ?? null;
}

export type PublicSalon = {
  slug: string; name: string; phone: string | null;
  page: {
    theme: ThemeName; accent: string; tagline: string | null; about: string | null; logoId: string | null; coverId: string | null;
    galleryIds: string[]; hidden: string[]; instagram: string | null; facebook: string | null; tiktok: string | null; whatsapp: string | null;
  };
  branches: { id: string; name: string; city: string | null; address: string | null; phone: string | null; mapUrl: string | null; hours: { weekday: number; openMin: number; closeMin: number }[] }[];
  categories: { id: string; nameEn: string; nameSi: string | null; nameTa: string | null }[];
  services: { id: string; categoryId: string; nameEn: string; nameSi: string | null; nameTa: string | null; minutes: number; priceCents: number; priceFrom: boolean }[];
  team: { id: string; name: string; title: string | null; branchIds: string[]; cannot: string[] }[];
};

export const DEFAULT_PAGE: PublicSalon["page"] = {
  theme: "classic", accent: "#0f766e", tagline: null, about: null, logoId: null, coverId: null,
  galleryIds: [], hidden: [], instagram: null, facebook: null, tiktok: null, whatsapp: null,
};

export async function loadSalon(tx: Tx, tenantId: string): Promise<PublicSalon> {
  const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: tenantId }, include: { page: true } });
  const branches = await tx.branch.findMany({ where: { active: true }, include: { hours: true }, orderBy: { createdAt: "asc" } });
  const categories = await tx.serviceCategory.findMany({ orderBy: { sortOrder: "asc" } });
  const services = await tx.service.findMany({ where: { hidden: false }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] });
  const team = await tx.staffProfile.findMany({
    where: { active: true, bookable: true, branches: { some: {} } },
    include: { jobTitle: true, branches: true, services: { where: { offered: false } } },
    orderBy: { createdAt: "asc" },
  });
  const p = tenant.page;
  return {
    slug: tenant.slug,
    name: tenant.name,
    phone: tenant.phone,
    page: p
      ? {
          theme: p.theme as ThemeName, accent: p.accent, tagline: p.tagline, about: p.about, logoId: p.logoId, coverId: p.coverId,
          galleryIds: p.galleryIds, hidden: p.hidden, instagram: p.instagram, facebook: p.facebook, tiktok: p.tiktok, whatsapp: p.whatsapp,
        }
      : DEFAULT_PAGE,
    branches: branches.map((b) => ({
      id: b.id, name: b.name, city: b.city, address: b.address, phone: b.phone, mapUrl: b.mapUrl,
      hours: b.hours.map((h) => ({ weekday: h.weekday, openMin: h.openMin, closeMin: h.closeMin })),
    })),
    categories: categories.map((c) => ({ id: c.id, nameEn: c.nameEn, nameSi: c.nameSi, nameTa: c.nameTa })),
    services: services.map((s) => ({
      id: s.id, categoryId: s.categoryId, nameEn: s.nameEn, nameSi: s.nameSi, nameTa: s.nameTa,
      minutes: s.durationMin + s.processingMin + s.finishMin, priceCents: Number(s.priceCents), priceFrom: s.priceFrom,
    })),
    team: team.map((s) => ({
      id: s.id, name: s.name, title: s.jobTitle?.name ?? null,
      branchIds: s.branches.map((b) => b.branchId), cannot: s.services.map((x) => x.serviceId),
    })),
  };
}

export async function findPublicSalon(slug: string): Promise<PublicSalon | null> {
  const id = await salonId(slug);
  return id ? db.forContext(contextFor(id), (tx) => loadSalon(tx, id)) : null;
}

export const slotQuery = z.object({
  branchId: z.uuid(),
  date: z.iso.date(),
  serviceIds: z.array(z.uuid()).min(1).max(10),
  staffId: z.uuid().nullable(),
});

async function slotsFor(tx: Tx, q: z.infer<typeof slotQuery>, ignoreBooking?: string) {
  const today = colomboDate();
  if (q.date < today || q.date > addDays(today, HORIZON_DAYS)) return [];
  const branch = await tx.branch.findFirst({ where: { id: q.branchId, active: true }, include: { hours: true } });
  const hours = branch?.hours.find((h) => h.weekday === weekdayOf(q.date));
  if (!branch || (await closedOn(tx, branch.id, q.date))) return [];
  const nekath = await tx.auspiciousTime.findMany({ where: { date: new Date(q.date) } });
  if (!hours && !nekath.length) return [];
  const services = await tx.service.findMany({ where: { id: { in: q.serviceIds }, hidden: false }, include: { staff: true } });
  if (q.serviceIds.some((id) => !services.some((s) => s.id === id))) return [];
  const dayStart = atMinutes(q.date, 0);
  const dayEnd = atMinutes(q.date, 1440);
  const staff = await tx.staffProfile.findMany({
    where: { active: true, bookable: true, id: q.staffId ?? undefined, branches: { some: { branchId: q.branchId } } },
    include: {
      branches: { include: { days: true } },
      leaves: { where: { fromDate: { lte: new Date(q.date) }, toDate: { gte: new Date(q.date) } } },
      segments: { where: { active: true, OR: ignoreBooking ? [{ bookingId: null }, { bookingId: { not: ignoreBooking } }] : undefined, startsAt: { lt: dayEnd }, endsAt: { gt: dayStart } } },
    },
  });
  const days: StaffDay[] = staff.map((s) => {
    const shift = s.branches.find((b) => b.branchId === q.branchId)?.days.find((d) => d.weekday === weekdayOf(q.date));
    const items = q.serviceIds.map((id) => {
      const service = services.find((x) => x.id === id)!;
      return forStaff(
        { ...service, priceCents: Number(service.priceCents) },
        s.id,
        service.staff.map((o) => ({ ...o, priceCents: o.priceCents === null ? null : Number(o.priceCents) })),
      );
    });
    return {
      staffId: s.id,
      shift: shift && !s.leaves.length ? { from: shift.startMin, to: shift.endMin } : null,
      busy: s.segments.map((x) => ({ from: minutesInto(q.date, x.startsAt), to: minutesInto(q.date, x.endsAt) })),
      items: items.every((i) => i !== null) ? items : null,
    };
  });
  const notBefore = q.date === today ? minutesInto(q.date, new Date()) + LEAD_MIN : 0;
  const slots = hours ? freeSlots({ from: hours.openMin, to: hours.closeMin }, days, notBefore) : [];
  // Nekath times are offered whatever the usual hours and shifts are, to anyone free and not on leave.
  const onLeave = new Set(staff.filter((s) => s.leaves.length).map((s) => s.id));
  for (const n of nekath) {
    if (n.minutes < notBefore || slots.some((s) => s.start === n.minutes)) continue;
    const free = days.find((d) => {
      if (onLeave.has(d.staffId) || !d.items?.length) return false;
      const { intervals } = busyIntervals(d.items);
      return !intervals.some((i) => d.busy.some((b) => overlaps({ from: n.minutes + i.from, to: n.minutes + i.to }, b)));
    });
    if (free) slots.push({ start: n.minutes, staffId: free.staffId });
  }
  return slots.sort((a, b) => a.start - b.start);
}

export async function publicSlots(slug: string, input: z.input<typeof slotQuery>, ip: string): Promise<number[]> {
  const q = slotQuery.parse(input);
  if (!(await allow(`slots:${ip}`, 200, 600))) throw new DomainError("tooMany");
  const id = await salonId(slug);
  if (!id) throw new DomainError("notFound");
  return (await db.forContext(contextFor(id), (tx) => slotsFor(tx, q))).map((s) => s.start);
}

/** Sends the booking code, limited per number, per visitor and per salon. */
export async function requestBookingCode(slug: string, phone: string, ip: string) {
  const to = toLkMobile(phone);
  if (!to) throw new DomainError("invalid");
  const id = await salonId(slug);
  if (!id) throw new DomainError("notFound");
  const within =
    (await allow(`book-otp:${to}`, 3, 600)) && (await allow(`book-otp-ip:${ip}`, 15, 3600)) && (await allow(`book-otp-salon:${id}`, 200, 86400));
  if (!within) throw new DomainError("tooMany");
  if (!smsAvailable()) throw new DomainError("smsUnavailable");
  await sendCode(`book:${id}:${to}`, to).catch((e: unknown) => {
    console.error("booking code:", e instanceof Error ? e.message : e);
    throw new DomainError("smsUnavailable");
  });
}

export const confirmInput = slotQuery.extend({
  start: z.number().int().min(0).max(1440),
  name: z.string().trim().min(1).max(80),
  phone: z.string(),
  code: z.string().regex(/^\d{6}$/),
  marketing: z.boolean(),
});

const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

/** Creates the booking once the phone is proven and the time is still free. */
export async function confirmBooking(slug: string, input: z.input<typeof confirmInput>): Promise<string> {
  const data = confirmInput.parse(input);
  const phone = toLkMobile(data.phone);
  const id = await salonId(slug);
  if (!phone || !id) throw new DomainError("invalid");
  if (!(await verifyCode(`book:${id}:${phone}`, data.code))) throw new DomainError("forbidden");
  const token = randomBytes(18).toString("base64url");
  const startsAt = atMinutes(data.date, data.start);

  const messageId = await db.forContext(contextFor(id), async (tx) => {
    const slot = (await slotsFor(tx, data)).find((s) => s.start === data.start);
    if (!slot) throw new DomainError("clash");
    const existing = await tx.customer.findUnique({ where: { tenantId_phone: { tenantId: id, phone } } });
    // Online input never overwrites what the salon recorded; it only fills gaps.
    const consent = data.marketing ? { consentAt: new Date(), consentSource: "online booking", optedOutAt: null } : {};
    const customerId = existing?.id ?? uuidv7();
    if (existing) await tx.customer.update({ where: { id: customerId }, data: { name: existing.name || data.name, ...consent } });
    else await tx.customer.create({ data: { id: customerId, tenantId: id, name: data.name, phone, ...consent } });
    await createBooking(
      tx,
      desk(id),
      { id: randomUUID(), branchId: data.branchId, startsAt: startsAt.toISOString(), items: data.serviceIds.map((serviceId) => ({ serviceId, staffId: slot.staffId })) },
      { source: "ONLINE", tokenHash: tokenHash(token), customerId },
    );
    const booking = await tx.booking.findUniqueOrThrow({ where: { tokenHash: tokenHash(token) } });
    await requestDepositIfNeeded(tx, id, { id: booking.id, branchId: data.branchId, customerId, serviceIds: data.serviceIds, startsAt });
    const tenant = await tx.tenant.findUniqueOrThrow({ where: { id } });
    return queueFromTemplate(tx, id, "booking_confirmation", phone, {
      salon: tenant.name,
      date: data.date,
      time: timeLabel(startsAt),
      link: `${process.env.BETTER_AUTH_URL}/b/${token}`,
    });
  });
  // Sent straight away; the background sender picks it up if this fails.
  await deliver(id, messageId).catch(() => {});
  return token;
}

async function byToken(token: string) {
  if (!/^[\w-]{24}$/.test(token)) return null;
  const [row] = await db.anonymous((tx) =>
    tx.$queryRaw<{ tenant: string; booking: string }[]>`SELECT tenant_id::text AS tenant, booking_id::text AS booking FROM booking_by_token(${tokenHash(token)})`,
  );
  return row ?? null;
}

export async function uploadDepositSlip(token: string, method: "bank" | "qr", bytes: Uint8Array) {
  const found = await byToken(token);
  if (!found) throw new DomainError("notFound");
  await submitSlip(found.tenant, found.booking, method === "qr" ? "qr" : "bank", bytes);
}

export async function managedBooking(token: string) {
  const found = await byToken(token);
  if (!found) return null;
  return db.forContext(contextFor(found.tenant), async (tx) => {
    const booking = await tx.booking.findUniqueOrThrow({
      where: { id: found.booking },
      include: { items: { orderBy: { sortOrder: "asc" }, include: { staff: true } }, branch: true },
    });
    const salon = await loadSalon(tx, found.tenant);
    const changeable =
      ["BOOKED", "CONFIRMED"].includes(booking.status) && booking.startsAt.getTime() - Date.now() > CHANGE_CUTOFF_MIN * 60_000;
    return {
      salon,
      deposit: await depositFor(tx, found.tenant, booking.id, `${process.env.BETTER_AUTH_URL}/b/${token}`),
      changeable,
      status: booking.status,
      startsAt: booking.startsAt.toISOString(),
      endsAt: booking.endsAt.toISOString(),
      branch: { id: booking.branchId, name: booking.branch.name, address: booking.branch.address, mapUrl: booking.branch.mapUrl, phone: booking.branch.phone },
      staffId: booking.items[0]!.staffId,
      staffName: booking.items[0]!.staff.name,
      items: booking.items.map((i) => ({ serviceId: i.serviceId, name: i.name, priceCents: Number(i.priceCents), priceFrom: i.priceFrom })),
    };
  });
}

async function changeable(token: string) {
  const found = await byToken(token);
  const current = await managedBooking(token);
  if (!found || !current) throw new DomainError("notFound");
  if (!current.changeable) throw new DomainError("forbidden");
  return { found, current };
}

export async function managedSlots(token: string, date: string): Promise<number[]> {
  const { found, current } = await changeable(token);
  const q = slotQuery.parse({ branchId: current.branch.id, date, serviceIds: current.items.map((i) => i.serviceId), staffId: current.staffId });
  return (await db.forContext(contextFor(found.tenant), (tx) => slotsFor(tx, q, found.booking))).map((s) => s.start);
}

export async function rescheduleByToken(token: string, date: string, start: number) {
  const { found, current } = await changeable(token);
  if (!(await managedSlots(token, date)).includes(start)) throw new DomainError("clash");
  await db.forContext(contextFor(found.tenant), (tx) =>
    moveBooking(tx, desk(found.tenant), {
      id: found.booking,
      startsAt: atMinutes(date, start).toISOString(),
      staffId: current.staffId,
    }),
  );
}

export async function cancelByToken(token: string) {
  const { found } = await changeable(token);
  await db.forContext(contextFor(found.tenant), (tx) =>
    setBookingStatus(tx, desk(found.tenant), { id: found.booking, status: "CANCELLED" }),
  );
}

/** A calendar file for the customer's phone. */
export function toIcs(b: { startsAt: string; endsAt: string; title: string; location: string }, uid: string): string {
  const stamp = (iso: string) => iso.replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const esc = (v: string) => v.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/[,;]/g, "\\$&");
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//SalonDesk//EN", "BEGIN:VEVENT", `UID:${uid}`,
    `DTSTAMP:${stamp(new Date().toISOString())}`, `DTSTART:${stamp(b.startsAt)}`, `DTEND:${stamp(b.endsAt)}`,
    `SUMMARY:${esc(b.title)}`, `LOCATION:${esc(b.location)}`, "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
}
