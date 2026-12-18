import type { BookingSource, BookingStatus, Role } from "@/generated/prisma/enums";
import type { Override, ServiceRule } from "@/lib/booking-time";

export type Names = { nameEn: string; nameSi: string | null; nameTa: string | null };

export type SnapBranch = {
  id: string; name: string; city: string | null; phone: string | null; address: string | null;
  hours: { weekday: number; openMin: number; closeMin: number }[];
};
export type SnapStaff = {
  id: string; name: string; bookable: boolean; branchIds: string[];
  days: { branchId: string; weekday: number; startMin: number; endMin: number }[];
  leaves: { fromDate: string; toDate: string }[];
};
export type SnapService = ServiceRule & Names & { categoryId: string; hidden: boolean };
export type SnapCustomer = { id: string; name: string; phone: string | null; notes: string | null; consent: boolean; allergies: string | null; memberBp: number };

export type SnapItem = {
  serviceId: string; staffId: string; name: string; startsAt: string;
  durationMin: number; processingMin: number; finishMin: number; bufferMin: number;
  priceCents: number; priceFrom: boolean;
};
export type SnapBooking = {
  deposit?: { amountCents: number; status: string; applied: boolean };
  id: string; branchId: string; customerId: string | null; status: BookingStatus; source: BookingSource;
  startsAt: string; endsAt: string; note: string | null; items: SnapItem[];
  /** True until the server has confirmed it. */
  pending?: boolean;
};

export type PayMethod = "CASH" | "CARD" | "BANK" | "QR";
export type SnapLine = { kind: "service" | "product"; refId: string; name: string; staffId: string | null; qty: number; unitCents: number };
export type SnapBill = {
  id: string; branchId: string; number: string; customerId: string | null; bookingId: string | null; createdAt: string;
  status: "PAID" | "PARTIAL" | "UNPAID" | "VOID";
  lines: (SnapLine & { totalCents: number })[];
  payments: { method: PayMethod | "DEPOSIT" | "VOUCHER" | "POINTS" | "PACKAGE"; amountCents: number; date: string }[];
  subtotalCents: number; discountCents: number; taxCents: number; taxInclusive: boolean; tipCents: number;
  totalCents: number; paidCents: number; refundedCents: number;
  pending?: boolean;
};

export type Snapshot = {
  me: { userId: string; role: Role; staffId: string | null };
  salon: { name: string; slug: string; publicUrl: string; phone: string | null; taxInclusive: boolean; receiptFooter: string | null };
  /** Code of this device in bill numbers. */
  deviceCode: string;
  products: { id: string; name: string; priceCents: number }[];
  taxes: { name: string; basisPoints: number }[];
  printers: { branchId: string; widthMm: 58 | 80; method: "system" | "bluetooth" | "usb" }[];
  bills: SnapBill[];
  stockAlerts: number;
  prepaidToday: { branchId: string; date: string; cents: number }[];
  dayNotes: { date: string; branchId: string | null; text: string; closed: boolean }[];
  branches: SnapBranch[];
  staff: SnapStaff[];
  categories: ({ id: string } & Names)[];
  services: SnapService[];
  overrides: Override[];
  customers: SnapCustomer[];
  bookings: SnapBooking[];
  range: { from: string; to: string };
  generatedAt: string;
};

export type OpBody =
  | {
      type: "booking.create";
      payload: {
        id: string; branchId: string; startsAt: string; walkIn: boolean; note?: string;
        items: { serviceId: string; staffId: string }[];
        customer?: { id: string; name: string; phone: string };
      };
    }
  | { type: "booking.move"; payload: { id: string; startsAt: string; staffId?: string; fromStaffId?: string } }
  | { type: "booking.status"; payload: { id: string; status: BookingStatus } }
  | {
      type: "bill.create";
      payload: {
        id: string; branchId: string; number: string; createdAt: string; bookingId?: string;
        customer?: { id: string; name: string; phone: string };
        lines: SnapLine[];
        discount: { kind: "amount"; cents: number } | { kind: "percent"; basisPoints: number } | null;
        taxes: { name: string; basisPoints: number }[];
        taxInclusive: boolean;
        tipCents: number;
        payments: { id: string; method: PayMethod; amountCents: number }[];
      };
    }
  | { type: "bill.payment"; payload: { billId: string; createdAt: string; payments: { id: string; method: PayMethod; amountCents: number }[] } }
  | { type: "receipt.sms"; payload: { billId: string; phone: string } }
  | { type: "customer.save"; payload: { id: string; name: string; phone: string; notes?: string; consent?: boolean } };

export type Op = OpBody & { opId: string; at: string };
export type OpResult = { opId: string; ok: boolean; error?: string };
