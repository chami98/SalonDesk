import { BellRing, CalendarDays, ChartColumn, Gem, Globe, PartyPopper, ReceiptText, Smartphone, Users, WifiOff } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { brand } from "@/config/brand";
import { colomboDate } from "@/lib/time";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { cardClass } from "@/ui/card";
import { DashboardMock } from "./dashboard-mock";

const FEATURES = [
  { key: "calendar", icon: CalendarDays },
  { key: "online", icon: Globe },
  { key: "noShows", icon: BellRing },
  { key: "billing", icon: ReceiptText },
  { key: "customers", icon: Users },
  { key: "reports", icon: ChartColumn },
] as const;
const STEPS = ["signUp", "setUp", "book"] as const;
const LOCAL = [
  { key: "offline", icon: WifiOff },
  { key: "phone", icon: Smartphone },
  { key: "calendar", icon: PartyPopper },
  { key: "bridal", icon: Gem },
] as const;
const FAQ = ["free", "after", "app", "internet", "branches", "staff"] as const;
const ANCHORS = ["features", "how", "faq"] as const;

const wrap = "mx-auto w-full max-w-6xl px-4 sm:px-6";
const section = cn(wrap, "scroll-mt-4 py-12 md:py-20");
const heading = "font-display text-2xl font-semibold text-balance md:text-3xl";
const link = "inline-flex min-h-12 items-center rounded-lg px-3 text-muted-foreground transition-colors hover:text-foreground";

/** The public front page. Always in the brand's black and red, whatever theme this device uses. */
export async function Landing({ trialDays }: { trialDays: number }) {
  const t = await getTranslations("landing");
  const getStarted = (
    <Button asChild size="lg">
      <Link href="/sign-in">{t("getStarted")}</Link>
    </Button>
  );

  return (
    <div className="bold min-h-dvh bg-background text-foreground">
      <header className={cn(wrap, "flex flex-wrap items-center justify-between gap-x-4 py-3")}>
        <p className="text-xl font-bold text-primary">{brand.name}</p>
        <nav aria-label={t("nav.label")} className="order-last flex w-full justify-center sm:order-none sm:w-auto">
          {ANCHORS.map((a) => (
            <a key={a} href={`#${a}`} className={link}>{t(`nav.${a}`)}</a>
          ))}
        </nav>
        <Button asChild variant="outline">
          <Link href="/sign-in">{t("signIn")}</Link>
        </Button>
      </header>

      <main>
        <div className={cn(wrap, "grid grid-cols-1 items-center gap-10 py-10 md:py-16 lg:grid-cols-2")}>
          <div className="flex flex-col gap-5 text-center lg:text-left">
            <h1 className="text-4xl leading-tight font-semibold text-balance md:text-5xl">{t("hero.title")}</h1>
            <p className="text-lg text-pretty text-muted-foreground">{t("hero.subtitle")}</p>
            <div className="flex flex-col gap-2 sm:items-center lg:items-start">
              {getStarted}
              <p className="text-sm text-muted-foreground">{t("hero.note", { days: trialDays })}</p>
            </div>
          </div>
          <DashboardMock />
        </div>

        <section id="features" aria-labelledby="features-title" className={section}>
          <h2 id="features-title" className={heading}>{t("features.title")}</h2>
          <ul className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ key, icon: Icon }) => (
              <li key={key} className={cn(cardClass, "flex flex-col gap-2 p-5")}>
                <Icon aria-hidden className="size-6 text-primary" />
                <h3 className="text-lg font-semibold">{t(`features.${key}.title`)}</h3>
                <p className="text-muted-foreground">{t(`features.${key}.body`)}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="how" aria-labelledby="how-title" className={section}>
          <h2 id="how-title" className={heading}>{t("how.title")}</h2>
          <ol className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
            {STEPS.map((key, i) => (
              <li key={key} className="flex gap-4">
                <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground">{i + 1}</span>
                <div>
                  <h3 className="text-lg font-semibold">{t(`how.${key}.title`)}</h3>
                  <p className="text-muted-foreground">{t(`how.${key}.body`)}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="local-title" className="border-y bg-card">
          <div className={section}>
            <h2 id="local-title" className={heading}>{t("local.title")}</h2>
            <ul className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
              {LOCAL.map(({ key, icon: Icon }) => (
                <li key={key} className="flex gap-4">
                  <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
                    <Icon className="size-6" />
                  </span>
                  <div>
                    <h3 className="text-lg font-semibold">{t(`local.${key}.title`)}</h3>
                    <p className="text-muted-foreground">{t(`local.${key}.body`)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* TODO: pricing. Plan prices in the database are placeholders, so none are shown. */}
        {/* TODO: testimonials from real salons. */}

        <section id="faq" aria-labelledby="faq-title" className={cn(section, "max-w-3xl")}>
          <h2 id="faq-title" className={heading}>{t("faq.title")}</h2>
          <div className="mt-6 flex flex-col gap-2">
            {FAQ.map((key) => (
              <details key={key} className={cardClass}>
                <summary className="flex min-h-14 items-center rounded-xl px-4 py-2 font-medium">{t(`faq.${key}.q`)}</summary>
                <p className="border-t p-4 text-muted-foreground">{t(`faq.${key}.a`, { days: trialDays })}</p>
              </details>
            ))}
          </div>
        </section>

        <section aria-labelledby="cta-title" className={cn(wrap, "pb-12 md:pb-20")}>
          <div className="flex flex-col items-center gap-4 rounded-xl border border-primary/30 bg-primary/8 px-4 py-10 text-center">
            <h2 id="cta-title" className={heading}>{t("cta.title")}</h2>
            <p className="text-muted-foreground">{t("cta.body")}</p>
            {getStarted}
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className={cn(wrap, "flex flex-col items-center gap-2 py-6 sm:flex-row sm:justify-between")}>
          <p>
            <span className="font-bold text-primary">{brand.name}</span>
            <span className="text-sm text-muted-foreground"> © {colomboDate().slice(0, 4)}</span>
          </p>
          <nav aria-label={t("footer.label")} className="flex">
            <Link href="/privacy" className={link}>{t("footer.privacy")}</Link>
            <Link href="/sign-in" className={link}>{t("signIn")}</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
