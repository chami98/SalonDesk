import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import QRCode from "qrcode";
import { tvBoard } from "@/domain/queue";
import { AutoRefresh } from "@/ui/auto-refresh";
import { Clock } from "@/ui/clock";
import { SalonLogo } from "@/ui/salon-logo";
import { Scissors } from "@/ui/scissors";

export const metadata: Metadata = { robots: { index: false }, referrer: "no-referrer" };

/** How many waiting names fit on a screen without scrolling. */
const SHOWN = 6;

export default async function TvPage({ params }: { params: Promise<{ token: string }> }) {
  const board = await tvBoard((await params).token);
  if (!board) notFound();
  const t = await getTranslations("queue");
  const tPublic = await getTranslations("public");
  const qr = await QRCode.toString(`${process.env.BETTER_AUTH_URL}/${board.slug}?b=${board.branchId}`, { type: "svg", margin: 1 });
  const hidden = board.waiting.length - SHOWN;

  return (
    <main className="tv-screen relative flex min-h-dvh flex-col gap-5 overflow-hidden p-4 lg:gap-8 lg:p-10">
      <AutoRefresh seconds={10} />
      <div aria-hidden className="tv-pole absolute inset-x-0 top-0 h-2 lg:h-3" />

      <header className="flex items-center justify-between gap-4 pt-2">
        <div className="flex min-w-0 items-center gap-4 lg:gap-6">
          {board.logoId && <SalonLogo id={board.logoId} className="size-16 rounded-2xl lg:size-28" />}
          <div className="min-w-0">
          <h1 className="font-display text-3xl font-bold text-primary lg:text-6xl">{board.salon}</h1>
          <p className="flex items-center gap-3 text-lg text-muted-foreground lg:text-2xl">
            <span aria-hidden className="tv-live size-2.5 shrink-0 rounded-full bg-success lg:size-3.5" />
            {board.branch}
          </p>
          </div>
        </div>
        <Clock />
      </header>

      <div aria-hidden className="relative h-10 shrink-0 overflow-hidden text-primary">
        <span className="absolute inset-x-0 top-1/2 border-t-2 border-dashed border-input" />
        <span className="tv-cut absolute top-0">
          <Scissors className="h-10 w-16" />
        </span>
      </div>

      <div className="grid flex-1 content-start gap-6 md:grid-cols-[3fr_2fr] lg:gap-10">
        <section aria-live="polite" className="flex flex-col gap-3 lg:gap-4">
          <h2 className="text-xl font-semibold lg:text-3xl">{t("serving")}</h2>
          <ul className="flex flex-col gap-3 lg:gap-4">
            {board.serving.map((e) => (
              <li key={e.number} className="tv-serving flex items-center gap-4 rounded-3xl bg-primary p-4 text-primary-foreground lg:gap-8 lg:p-6">
                <span className="flex size-20 shrink-0 items-center justify-center rounded-2xl bg-background text-4xl font-bold text-primary tabular-nums lg:size-32 lg:text-7xl">{e.number}</span>
                <span className="min-w-0 flex-1 truncate text-4xl font-bold lg:text-7xl">{e.name}</span>
                <Scissors className="hidden h-14 w-24 shrink-0 sm:block lg:h-20 lg:w-32" />
              </li>
            ))}
          </ul>
          {board.serving.length === 0 && (
            <div className="flex flex-col items-center gap-4 rounded-3xl border-2 border-dashed border-input py-10">
              <Scissors className="h-20 w-32 text-primary" />
              {board.waiting.length === 0 && <p className="text-xl text-muted-foreground lg:text-3xl">{t("empty")}</p>}
            </div>
          )}
        </section>

        <section className="flex flex-col gap-3 lg:gap-4">
          <h2 className="flex items-center justify-between gap-3 text-xl font-semibold lg:text-3xl">
            {t("next")}
            <span className="rounded-full bg-accent px-4 py-1 text-base lg:text-2xl">{t("waitingCount", { count: board.waiting.length })}</span>
          </h2>
          <ol className="flex flex-col gap-2 lg:gap-3">
            {board.waiting.slice(0, SHOWN).map((e, i) => (
              <li key={e.number} style={{ animationDelay: `${i * 90}ms` }} className="tv-next flex items-center gap-4 rounded-2xl border bg-card p-2 shadow-card first:border-2 first:border-primary lg:p-3">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-accent text-2xl font-bold tabular-nums lg:size-16 lg:text-4xl">{e.number}</span>
                <span className="min-w-0 truncate text-2xl font-medium lg:text-4xl">{e.name}</span>
              </li>
            ))}
          </ol>
          {hidden > 0 && <p className="text-center text-lg text-muted-foreground lg:text-2xl">{t("moreWaiting", { count: hidden })}</p>}
        </section>
      </div>

      <footer className="flex items-center justify-end gap-4">
        <p className="text-right text-lg font-semibold lg:text-2xl">{tPublic("scanToBook")}</p>
        <div aria-hidden className="size-24 shrink-0 overflow-hidden rounded-xl bg-white lg:size-36" dangerouslySetInnerHTML={{ __html: qr }} />
      </footer>
    </main>
  );
}
