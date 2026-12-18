import { billStatus, billTotals } from "@/lib/bill-math";
import { busyIntervals, forStaff } from "@/lib/booking-time";
import { colomboDate } from "@/lib/time";
import { toLkMobile } from "@/lib/phone";
import type { Op, SnapBill, SnapBooking, SnapCustomer, Snapshot, SnapItem } from "./types";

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
    allergies: found?.allergies ?? null,
    memberBp: found?.memberBp ?? 0,
  };
  return { id: next.id, customers: found ? list.map((x) => (x.id === found.id ? next : x)) : [...list, next] };
}

/** What the screen shows: the last server copy plus changes not yet confirmed. */
export function applyOp(s: Snapshot, op: Op): Snapshot {
  switch (op.type) {
    case "receipt.sms":
      return s;
    case "bill.create": {
      const p = op.payload;
      if (s.bills.some((b) => b.id === p.id)) return s;
      const saved = p.customer ? saveCustomer(s.customers, p.customer) : null;
      const t = billTotals(p.lines, p.discount, p.taxes, p.taxInclusive, p.tipCents);
      let paid = p.payments.reduce((n, x) => n + x.amountCents, 0);
      const held = s.bookings.find((b) => b.id === p.bookingId)?.deposit;
      const fromDeposit = held?.status === "PAID" && !held.applied ? Math.min(held.amountCents, t.due - paid) : 0;
      paid += fromDeposit;
      const bill: SnapBill = {
        id: p.id, branchId: p.branchId, number: p.number, createdAt: p.createdAt, customerId: saved?.id ?? null,
        bookingId: p.bookingId ?? null, status: billStatus(t.due, paid),
        lines: p.lines.map((l, i) => ({ ...l, totalCents: t.lineTotals[i]! })),
        payments: [...p.payments, ...(fromDeposit ? [{ method: "DEPOSIT" as const, amountCents: fromDeposit }] : [])].map((x) => ({
          method: x.method, amountCents: x.amountCents, date: colomboDate(new Date(p.createdAt)),
        })),
        subtotalCents: t.subtotal, discountCents: t.discount, taxCents: t.tax, taxInclusive: p.taxInclusive, tipCents: t.tip,
        totalCents: t.total, paidCents: paid, refundedCents: 0, pending: true,
      };
      const bookings = s.bookings.map((b) =>
        b.id === p.bookingId ? { ...b, status: "DONE" as const, deposit: b.deposit && fromDeposit ? { ...b.deposit, applied: true } : b.deposit } : b,
      );
      return { ...s, customers: saved?.customers ?? s.customers, bills: [bill, ...s.bills], bookings };
    }
    case "bill.payment": {
      const p = op.payload;
      return {
        ...s,
        bills: s.bills.map((b) => {
          if (b.id !== p.billId) return b;
          const paid = b.paidCents + p.payments.reduce((n, x) => n + x.amountCents, 0);
          const added = p.payments.map((x) => ({ method: x.method, amountCents: x.amountCents, date: colomboDate(new Date(p.createdAt)) }));
          return { ...b, paidCents: paid, status: billStatus(b.totalCents + b.tipCents, paid), payments: [...b.payments, ...added], pending: true };
        }),
      };
    }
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
