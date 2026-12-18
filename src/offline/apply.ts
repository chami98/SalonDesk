import { busyIntervals, forStaff } from "@/lib/booking-time";
import { toLkMobile } from "@/lib/phone";
import type { Op, SnapBooking, SnapCustomer, Snapshot, SnapItem } from "./types";

const plus = (iso: string, min: number) => new Date(Date.parse(iso) + min * 60_000).toISOString();

function timed(items: Omit<SnapItem, "startsAt">[], startsAt: string) {
  const { starts, total } = busyIntervals(items);
  return { items: items.map((i, n) => ({ ...i, startsAt: plus(startsAt, starts[n]!) })), startsAt, endsAt: plus(startsAt, total) };
}

function saveCustomer(list: SnapCustomer[], c: { id: string; name: string; phone: string; notes?: string; consent?: boolean }) {
  const phone = c.phone ? toLkMobile(c.phone) : null;
  const found = list.find((x) => x.id === c.id) ?? (phone ? list.find((x) => x.phone === phone) : undefined);
  const next: SnapCustomer = {
    id: found?.id ?? c.id,
    name: c.name || found?.name || "",
    phone: phone ?? found?.phone ?? null,
    notes: c.notes ?? found?.notes ?? null,
    consent: c.consent ?? found?.consent ?? false,
  };
  return { id: next.id, customers: found ? list.map((x) => (x.id === found.id ? next : x)) : [...list, next] };
}

/** What the screen shows: the last server copy plus changes not yet confirmed. */
export function applyOp(s: Snapshot, op: Op): Snapshot {
  switch (op.type) {
    case "customer.save":
      return { ...s, customers: saveCustomer(s.customers, op.payload).customers };
    case "booking.create": {
      const p = op.payload;
      if (s.bookings.some((b) => b.id === p.id)) return s;
      const saved = p.customer ? saveCustomer(s.customers, p.customer) : null;
      const items = p.items.flatMap(({ serviceId, staffId }) => {
        const service = s.services.find((x) => x.id === serviceId);
        const rule = service && forStaff(service, staffId, s.overrides);
        if (!rule) return [];
        return [{
          serviceId, staffId, name: rule.nameEn,
          durationMin: rule.durationMin, processingMin: rule.processingMin, finishMin: rule.finishMin, bufferMin: rule.bufferMin,
          priceCents: rule.priceCents, priceFrom: rule.priceFrom,
        }];
      });
      const booking: SnapBooking = {
        id: p.id, branchId: p.branchId, customerId: saved?.id ?? null,
        status: p.walkIn ? "ARRIVED" : "BOOKED", source: p.walkIn ? "WALK_IN" : "STAFF",
        note: p.note ?? null, pending: true, ...timed(items, p.startsAt),
      };
      return { ...s, customers: saved?.customers ?? s.customers, bookings: [...s.bookings, booking] };
    }
    case "booking.move": {
      const { id, startsAt, staffId, fromStaffId } = op.payload;
      return {
        ...s,
        bookings: s.bookings.map((b) =>
          b.id !== id
            ? b
            : {
                ...b,
                pending: true,
                ...timed(
                  b.items.map((i) => (staffId && (!fromStaffId || i.staffId === fromStaffId) ? { ...i, staffId } : i)),
                  startsAt,
                ),
              },
        ),
      };
    }
    case "booking.status":
      return {
        ...s,
        bookings: s.bookings.map((b) => (b.id === op.payload.id ? { ...b, status: op.payload.status, pending: true } : b)),
      };
  }
}
