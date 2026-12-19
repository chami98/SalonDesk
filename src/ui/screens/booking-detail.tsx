"use client";

import { MessageCircle, Phone, ReceiptText } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { formatDate } from "@/lib/format";
import { can } from "@/domain/permissions";
import { atMinutes, colomboDate, fromMinutes, minutesInto, timeLabel, toMinutes } from "@/lib/time";
import { useStore } from "@/offline/store";
import type { OpBody, SnapBooking, Snapshot } from "@/offline/types";
import type { BookingStatus } from "@/generated/prisma/enums";
import { Button } from "@/ui/button";
import { Field, SelectField } from "@/ui/fields";
import { StatusPill } from "@/ui/status";
import { useNotify } from "@/ui/notify";
import { Sheet } from "@/ui/sheet";
import { customerLabel, money } from "./common";

const NEXT: Record<BookingStatus, BookingStatus[]> = {
  BOOKED: ["CONFIRMED", "ARRIVED"],
  CONFIRMED: ["ARRIVED"],
  ARRIVED: ["IN_SERVICE", "DONE"],
  IN_SERVICE: ["DONE"],
  DONE: [],
  NO_SHOW: ["BOOKED"],
  CANCELLED: ["BOOKED"],
};

export function BookingDetail({ data, booking, onClose }: { data: Snapshot; booking: SnapBooking; onClose: () => void }) {
  const t = useTranslations();
  const { dispatch, discard } = useStore();
  const notify = useNotify();
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState<BookingStatus | null>(null);
  const locale = useLocale();
  const date = colomboDate(new Date(booking.startsAt));
  const [newDate, setNewDate] = useState(date);
  const [newTime, setNewTime] = useState(fromMinutes(minutesInto(date, booking.startsAt)));
  const [newStaff, setNewStaff] = useState("");

  const customer = data.customers.find((c) => c.id === booking.customerId);
  const manages = can(data.me.role, "booking.manage");
  const stylistAllowed = booking.items.some((i) => i.staffId === data.me.staffId);
  const next = NEXT[booking.status].filter((s) => manages || (stylistAllowed && s !== "CONFIRMED" && s !== "BOOKED"));
  const open = !["DONE", "NO_SHOW", "CANCELLED"].includes(booking.status);
  const branchStaff = data.staff.filter((s) => s.bookable && s.branchIds.includes(booking.branchId));

  async function run(op: OpBody) {
    setError("");
    const result = await dispatch(op);
    if (result && !result.ok) {
      discard(result.opId);
      setError(t(`errors.${result.error ?? "invalid"}`));
      return false;
    }
    return true;
  }
  const status = (s: BookingStatus) => run({ type: "booking.status", payload: { id: booking.id, status: s } });

  return (
    <Sheet title={customerLabel(data, booking, t("booking.walkInCustomer"))} onClose={onClose}>
      <p>
        <StatusPill status={booking.status} /> {formatDate(date, locale)} · {timeLabel(booking.startsAt)}–{timeLabel(booking.endsAt)}
        {booking.pending && <> · {t("sync.notSent")}</>}
      </p>
      <ul className="divide-y">
        {booking.items.map((i, n) => (
          <li key={n} className="flex justify-between gap-2 py-2">
            <span>
              {i.name}
              <span className="block text-sm text-muted-foreground">
                {timeLabel(i.startsAt)} · {data.staff.find((s) => s.id === i.staffId)?.name}
              </span>
            </span>
            <span>{money(i.priceCents)}</span>
          </li>
        ))}
      </ul>
      {customer?.allergies && <p role="note" className="rounded-md border border-destructive p-2 font-medium">{t("profile.allergies")}: {customer.allergies}</p>}
      {customer?.notes && <p className="rounded-md bg-secondary p-2 text-sm">{customer.notes}</p>}
      {customer?.phone && (
        <div className="grid grid-cols-2 gap-2">
          <Button asChild variant="outline"><a href={`tel:${customer.phone}`}><Phone aria-hidden />{t("public.call")}</a></Button>
          <Button asChild variant="outline">
            <a href={`https://wa.me/${customer.phone.slice(1)}`} target="_blank" rel="noreferrer"><MessageCircle aria-hidden />WhatsApp</a>
          </Button>
        </div>
      )}
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {next.map((s, i) => (
        <Button key={s} size="lg" variant={i === next.length - 1 ? "default" : "outline"} onClick={() => void status(s)}>
          {s === "BOOKED" ? t("booking.restore") : t(`booking.mark.${s}`)}
        </Button>
      ))}
      {can(data.me.role, "bill.create") && booking.status !== "CANCELLED" && booking.status !== "NO_SHOW" && (
        <Button asChild variant="outline">
          <Link href={`/bill?booking=${booking.id}`}><ReceiptText aria-hidden />{t("booking.bill")}</Link>
        </Button>
      )}
      {manages && open && (
        <>
          <details className="rounded-xl border">
            <summary className="flex min-h-12 cursor-pointer items-center px-3 font-medium text-primary">{t("booking.reschedule")}</summary>
            <div className="flex flex-col gap-2 border-t p-3">
              <div className="grid grid-cols-2 gap-2">
                <Field label={t("booking.date")} name="newDate" type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} />
                <Field label={t("booking.time")} name="newTime" type="time" value={newTime} onChange={(e) => setNewTime(e.target.value)} />
              </div>
              <SelectField
                label={t("booking.stylist")}
                value={newStaff}
                onChange={(e) => setNewStaff(e.target.value)}
                options={[{ value: "", label: t("booking.sameStylist") }, ...branchStaff.map((s) => ({ value: s.id, label: s.name }))]}
              />
              <Button
                onClick={async () => {
                  const at = toMinutes(newTime);
                  if (at === null || !newDate) return setError(t("errors.invalid"));
                  const ok = await run({
                    type: "booking.move",
                    payload: { id: booking.id, startsAt: atMinutes(newDate, at).toISOString(), staffId: newStaff || undefined },
                  });
                  if (!ok) return;
                  notify(t("toast.moved"));
                  onClose();
                }}
              >
                {t("booking.reschedule")}
              </Button>
            </div>
          </details>
          <div className="grid grid-cols-2 gap-2">
            {(["NO_SHOW", "CANCELLED"] as const).map((s) => (
              <Button
                key={s}
                variant={confirming === s ? "destructive" : "ghost"}
                className="h-auto min-h-12 whitespace-normal"
                onClick={async () => {
                  if (confirming !== s) return setConfirming(s);
                  if (!(await status(s))) return;
                  notify(t("toast.moved"));
                  onClose();
                }}
              >
                {confirming === s ? t("booking.confirmAgain") : t(`booking.mark.${s}`)}
              </Button>
            ))}
          </div>
        </>
      )}
    </Sheet>
  );
}
