"use client";

import { isNewMoney } from "@/lib/bill-math";
import { CalendarDays, Copy, ExternalLink, ReceiptText, UserPlus } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { can } from "@/domain/permissions";
import { addDays, colomboDate, timeLabel, weekdayOf } from "@/lib/time";
import { useStore } from "@/offline/store";
import type { Snapshot } from "@/offline/types";
import { Button } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { Section } from "@/ui/fields";
import { BookingDetail } from "./booking-detail";
import { DayNotes } from "./day-notes";
import { customerLabel, money, WithData } from "./common";
import { NewBooking } from "./new-booking";

export function TodayScreen() {
  return <WithData>{(data) => <Today data={data} />}</WithData>;
}

function Today({ data }: { data: Snapshot }) {
  const t = useTranslations();
  const { branchId } = useStore();
  const [openId, setOpenId] = useState<string | null>(null);
  const [walkIn, setWalkIn] = useState(false);
  const [copied, setCopied] = useState(false);
  const today = colomboDate();
  const monday = addDays(today, -((weekdayOf(today) + 6) % 7));
  const here = data.bookings.filter((b) => b.branchId === branchId);
  const todays = here.filter((b) => colomboDate(new Date(b.startsAt)) === today && b.status !== "CANCELLED");
  const week = here.filter((b) => {
    const d = colomboDate(new Date(b.startsAt));
    return d >= monday && d <= addDays(monday, 6);
  });
  const stats = [
    { label: t("today.weekBooked"), value: week.filter((b) => b.status !== "CANCELLED").length },
    { label: t("today.weekDone"), value: week.filter((b) => b.status === "DONE").length },
    { label: t("today.weekMissed"), value: week.filter((b) => b.status === "NO_SHOW").length },
  ];
  const open = here.find((b) => b.id === openId);
  // From the copy on this device, so the figure is right offline too.
  const takings = data.bills
    .filter((b) => b.branchId === branchId && b.status !== "VOID")
    .flatMap((b) => b.payments)
    .filter((p) => p.date === today && isNewMoney(p.method))
    .reduce((n, p) => n + p.amountCents, 0)
    + data.prepaidToday.filter((p) => p.branchId === branchId && p.date === today).reduce((n, p) => n + p.cents, 0);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">{t("nav.today")}</h1>
      <DayNotes data={data} date={today} branchId={branchId} />
      <div className="grid grid-cols-2 gap-2">
        {can(data.me.role, "booking.manage") && (
          <Button size="lg" onClick={() => setWalkIn(true)}><UserPlus aria-hidden />{t("booking.walkIn")}</Button>
        )}
        {can(data.me.role, "bill.create") && (
          <Button asChild size="lg" variant="outline"><Link href="/bill"><ReceiptText aria-hidden />{t("today.newBill")}</Link></Button>
        )}
      </div>
      {can(data.me.role, "bill.create") && (
        <p className="flex items-center justify-between gap-2 rounded-xl border bg-card p-4">
          <span>{t("today.takings")}</span>
          <strong className="text-2xl" data-testid="takings">{money(takings)}</strong>
        </p>
      )}
      {data.stockAlerts > 0 && (
        <Link href="/stock" className="flex min-h-12 items-center rounded-xl border border-destructive bg-card px-4">
          {t("today.stockAlerts", { n: data.stockAlerts })}
        </Link>
      )}
      <dl className="grid grid-cols-3 gap-2">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border bg-card p-3 text-center">
            <dd className="text-2xl font-bold">{s.value}</dd>
            <dt className="text-xs text-muted-foreground">{s.label}</dt>
          </div>
        ))}
      </dl>
      {todays.length === 0 ? (
        <EmptyState icon={CalendarDays} title={t("today.emptyTitle")} body={t("today.emptyBody")} />
      ) : (
        <Section title={t("today.appointments")}>
          <ul className="divide-y">
            {todays.map((b) => (
              <li key={b.id}>
                <button type="button" onClick={() => setOpenId(b.id)} className="flex min-h-14 w-full items-center gap-3 text-left">
                  <span className="w-12 shrink-0 font-semibold">{timeLabel(b.startsAt)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{customerLabel(data, b, t("booking.walkInCustomer"))}</span>
                    <span className="block truncate text-sm text-muted-foreground">{b.items.map((i) => i.name).join(", ")}</span>
                  </span>
                  <span className="text-xs">{t(`status.${b.status}`)}</span>
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section title={t("today.publicLink")}>
        <p className="break-all text-sm">{data.salon.publicUrl}</p>
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            onClick={async () => {
              await navigator.clipboard.writeText(data.salon.publicUrl);
              setCopied(true);
            }}
          >
            <Copy aria-hidden />{copied ? t("qr.copied") : t("qr.copy")}
          </Button>
          <Button asChild variant="outline">
            <a href={data.salon.publicUrl} target="_blank" rel="noreferrer"><ExternalLink aria-hidden />{t("today.open")}</a>
          </Button>
        </div>
      </Section>
      {open && <BookingDetail data={data} booking={open} onClose={() => setOpenId(null)} />}
      {walkIn && <NewBooking data={data} walkIn onClose={() => setWalkIn(false)} />}
    </div>
  );
}
