"use client";

import { isNewMoney } from "@/lib/bill-math";
import { CalendarDays, CalendarPlus, Copy, ExternalLink, ReceiptText, TriangleAlert, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { can } from "@/domain/permissions";
import { addDays, colomboDate, timeLabel, weekdayOf } from "@/lib/time";
import { cn } from "@/lib/utils";
import { useStore } from "@/offline/store";
import type { Snapshot } from "@/offline/types";
import { Avatar } from "@/ui/avatar";
import { Button } from "@/ui/button";
import { cardClass } from "@/ui/card";
import { StatusPill } from "@/ui/status";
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
  const [adding, setAdding] = useState<"walkIn" | "booking" | null>(null);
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

  const kpis = [
    ...(can(data.me.role, "bill.create") ? [{ label: t("today.takings"), value: money(takings), testId: "takings", strong: true }] : []),
    { label: t("today.appointments"), value: todays.length },
    ...stats,
  ] as { label: string; value: string | number; testId?: string; strong?: boolean }[];

  return (
    <div data-wide className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl font-semibold">{t("nav.today")}</h1>
        <div data-tour="actions" className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap [&>*]:min-w-0 [&>*]:[overflow-wrap:anywhere]">
          {can(data.me.role, "booking.manage") && (
            <>
              <Button onClick={() => setAdding("walkIn")}><UserPlus aria-hidden />{t("booking.walkIn")}</Button>
              <Button variant="outline" onClick={() => setAdding("booking")}><CalendarPlus aria-hidden />{t("booking.new")}</Button>
            </>
          )}
          {can(data.me.role, "bill.create") && (
            <Button asChild variant="outline"><Link href="/bill"><ReceiptText aria-hidden />{t("today.newBill")}</Link></Button>
          )}
          {can(data.me.role, "customers.view") && (
            <Button asChild variant="outline"><Link href="/customers?add=1"><Users aria-hidden />{t("customers.add")}</Link></Button>
          )}
        </div>
      </div>
      <DayNotes data={data} date={today} branchId={branchId} />
      {data.stockAlerts > 0 && (
        <Link href="/stock" className="flex min-h-12 items-center gap-3 rounded-xl border border-destructive bg-destructive/10 px-4">
          <TriangleAlert className="size-5 shrink-0 text-destructive" aria-hidden />
          {t("today.stockAlerts", { n: data.stockAlerts })}
        </Link>
      )}
      <dl className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-5">
        {kpis.map((k) => (
          <div key={k.label} className={cn(cardClass, "flex flex-col-reverse justify-end p-4", k.strong && "col-span-2 border-primary/30 bg-primary/8 md:col-span-1")}>
            <dd className="text-2xl font-semibold tabular-nums" data-testid={k.testId}>{k.value}</dd>
            <dt className="text-sm text-muted-foreground">{k.label}</dt>
          </div>
        ))}
      </dl>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
      {todays.length === 0 ? (
        <EmptyState icon={CalendarDays} title={t("today.emptyTitle")} body={t("today.emptyBody")} />
      ) : (
        <Section title={t("today.appointments")}>
          <ul className="divide-y">
            {todays.map((b) => {
              const label = customerLabel(data, b, t("booking.walkInCustomer"));
              return (
                <li key={b.id}>
                  <button type="button" onClick={() => setOpenId(b.id)} className="flex min-h-16 w-full items-center gap-3 rounded-lg px-1 text-left transition-colors hover:bg-accent">
                    <span className="w-12 shrink-0 font-semibold tabular-nums">{timeLabel(b.startsAt)}</span>
                    <Avatar name={label} className="max-sm:hidden" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{label}</span>
                      <span className="block truncate text-sm text-muted-foreground">{b.items.map((i) => i.name).join(", ")}</span>
                    </span>
                    <StatusPill status={b.status} />
                  </button>
                </li>
              );
            })}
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
      </div>
      {open && <BookingDetail data={data} booking={open} onClose={() => setOpenId(null)} />}
      {adding && <NewBooking data={data} walkIn={adding === "walkIn"} onClose={() => setAdding(null)} />}
    </div>
  );
}
