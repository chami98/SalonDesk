import { CalendarPlus, MapPin, Phone } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { publicTheme } from "@/config/themes";
import { formatLkr } from "@/domain/money";
import { managedBooking } from "@/domain/public";
import { formatDate } from "@/lib/format";
import { timeLabel } from "@/lib/time";
import { Button } from "@/ui/button";
import { LanguageSwitcher } from "@/ui/language-switcher";
import { PayHereForm } from "@/ui/payhere-form";
import { SlipUpload } from "./deposit";
import { ManageActions } from "./actions-view";

// The link is a secret: keep it out of search engines and referrer headers.
export const metadata: Metadata = { robots: { index: false }, referrer: "no-referrer" };

export default async function ManagePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ new?: string }> }) {
  const { token } = await params;
  const b = await managedBooking(token);
  if (!b) notFound();
  const t = await getTranslations();
  const locale = await getLocale();
  const phone = b.branch.phone ?? b.salon.phone;
  const isNew = Boolean((await searchParams).new);
  const look = publicTheme(b.salon.page.theme, b.salon.page.accent);
  return (
    <div style={look.style as React.CSSProperties} className={`${look.className} min-h-dvh bg-background text-foreground`}>
      <main className="mx-auto flex max-w-lg flex-col gap-4 px-4 py-6">
        <p className="text-center text-xl font-bold" style={{ color: "var(--accent-text)" }}>{b.salon.name}</p>
        <h1 className="text-center text-2xl font-semibold">
          {b.status === "CANCELLED" ? t("public.cancelled") : isNew ? t("public.booked") : t("public.yourBooking")}
        </h1>
        <section className="flex flex-col gap-1 rounded-xl border bg-card shadow-card p-4">
          <p className="text-lg font-semibold">{formatDate(b.startsAt, locale)} · {timeLabel(b.startsAt)}</p>
          <p>{b.branch.name} · {b.staffName}</p>
          <p className="text-muted-foreground">{b.branch.address}</p>
          <ul className="mt-2 divide-y">
            {b.items.map((i, n) => (
              <li key={n} className="flex justify-between py-1">
                <span>{i.name}</span>
                <span>{i.priceFrom ? t("services.from", { price: formatLkr(BigInt(i.priceCents)) }) : formatLkr(BigInt(i.priceCents))}</span>
              </li>
            ))}
          </ul>
        </section>
        {b.deposit && b.status !== "CANCELLED" && (
          <section className="flex flex-col gap-3 rounded-xl border-2 bg-card p-4">
            <p role="status" className="font-semibold">{t(`deposit.customer.${b.deposit.status}`, { amount: formatLkr(BigInt(b.deposit.amountCents)) })}</p>
            {b.deposit.expiresAt && ["REQUESTED", "REJECTED"].includes(b.deposit.status) && (
              <p className="text-sm">{t("deposit.until", { date: formatDate(b.deposit.expiresAt, locale), time: timeLabel(b.deposit.expiresAt) })}</p>
            )}
            {b.deposit.payhere && <PayHereForm form={b.deposit.payhere} label={t("deposit.payOnline")} />}
            {b.deposit.qrImageId && (
              <figure className="flex flex-col items-center gap-1">
                {/* The salon's own LankaQR code. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/media/${b.deposit.qrImageId}`} alt={t("deposit.qrAlt")} className="max-w-60" />
                <figcaption className="text-sm">{t("deposit.qrAlt")}</figcaption>
              </figure>
            )}
            {b.deposit.bankDetails && <p className="whitespace-pre-line text-sm">{b.deposit.bankDetails}</p>}
            {(b.deposit.bankDetails || b.deposit.qrImageId) && <SlipUpload token={token} hasQr={Boolean(b.deposit.qrImageId)} />}
          </section>
        )}
        {b.status !== "CANCELLED" && (
          <div className="grid grid-cols-2 gap-2">
            {b.branch.mapUrl && <Button asChild variant="outline"><a href={b.branch.mapUrl} target="_blank" rel="noreferrer"><MapPin aria-hidden />{t("public.directions")}</a></Button>}
            <Button asChild variant="outline"><a href={`/b/${token}/ics`}><CalendarPlus aria-hidden />{t("public.addCalendar")}</a></Button>
            {phone && <Button asChild variant="outline"><a href={`tel:${phone}`}><Phone aria-hidden />{t("public.call")}</a></Button>}
          </div>
        )}
        {b.changeable ? <ManageActions token={token} /> : b.status !== "CANCELLED" && <p className="text-center text-muted-foreground">{t("public.cannotChange")}</p>}
        <Button asChild variant="ghost"><a href={`/${b.salon.slug}`}>{t("public.backToSalon")}</a></Button>
        <LanguageSwitcher />
      </main>
    </div>
  );
}
