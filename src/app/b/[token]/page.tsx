import { CalendarPlus, MapPin, Phone } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { themeVars } from "@/config/themes";
import { formatLkr } from "@/domain/money";
import { managedBooking } from "@/domain/public";
import { colomboDate, timeLabel } from "@/lib/time";
import { Button } from "@/ui/button";
import { LanguageSwitcher } from "@/ui/language-switcher";
import { ManageActions } from "./actions-view";

// The link is a secret: keep it out of search engines and referrer headers.
export const metadata: Metadata = { robots: { index: false }, referrer: "no-referrer" };

export default async function ManagePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ new?: string }> }) {
  const { token } = await params;
  const b = await managedBooking(token);
  if (!b) notFound();
  const t = await getTranslations();
  const phone = b.branch.phone ?? b.salon.phone;
  const isNew = Boolean((await searchParams).new);
  return (
    <div style={themeVars(b.salon.page.theme, b.salon.page.accent) as React.CSSProperties} className="min-h-dvh bg-background text-foreground">
      <main className="mx-auto flex max-w-lg flex-col gap-4 px-4 py-6">
        <p className="text-center text-xl font-bold" style={{ color: "var(--accent-text)" }}>{b.salon.name}</p>
        <h1 className="text-center text-2xl font-semibold">
          {b.status === "CANCELLED" ? t("public.cancelled") : isNew ? t("public.booked") : t("public.yourBooking")}
        </h1>
        <section className="flex flex-col gap-1 rounded-xl border bg-card p-4">
          <p className="text-lg font-semibold">{colomboDate(new Date(b.startsAt))} · {timeLabel(b.startsAt)}</p>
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
