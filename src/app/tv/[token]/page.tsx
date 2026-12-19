import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import QRCode from "qrcode";
import { tvBoard } from "@/domain/queue";
import { AutoRefresh } from "@/ui/auto-refresh";
import { Clock } from "@/ui/clock";
import { SalonLogo } from "@/ui/salon-logo";
import { Scissors } from "@/ui/scissors";
import { TvWaiting } from "@/ui/tv-waiting";

export const metadata: Metadata = { robots: { index: false }, referrer: "no-referrer" };

export default async function TvPage({ params }: { params: Promise<{ token: string }> }) {
  const board = await tvBoard((await params).token);
  if (!board) notFound();
  const t = await getTranslations("queue");
  const tPublic = await getTranslations("public");
  const qr = await QRCode.toString(`${process.env.BETTER_AUTH_URL}/${board.slug}?b=${board.branchId}`, { type: "svg", margin: 1 });
  // Many people: smaller "now serving" cards, and more room for the waiting list.
  const crowded = board.serving.length > 3;
  const long = board.waiting.length > 6;

  return (
    <main className="tv-screen relative flex min-h-dvh flex-col gap-5 overflow-hidden p-4 md:h-dvh md:gap-6 md:p-10">
      <AutoRefresh seconds={10} />
      <div aria-hidden className="tv-pole absolute inset-x-0 top-0 h-2 md:h-3" />

      <header className="flex items-center justify-between gap-4 pt-2">
        <div className="flex min-w-0 items-center gap-4 md:gap-6">
          {board.logoId && <SalonLogo id={board.logoId} className="size-16 rounded-2xl md:size-28" />}
          <div className="min-w-0">
          <h1 className="font-display text-3xl font-bold text-primary md:text-6xl">{board.salon}</h1>
          <p className="flex items-center gap-3 text-lg text-muted-foreground md:text-2xl">
            <span aria-hidden className="tv-live size-2.5 shrink-0 rounded-full bg-success md:size-3.5" />
            {board.branch}
          </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-6">
          <div className="hidden items-center gap-3 md:flex">
            <p className="max-w-40 text-right text-xl font-semibold">{tPublic("scanToBook")}</p>
            <div aria-hidden className="size-28 overflow-hidden rounded-xl bg-white" dangerouslySetInnerHTML={{ __html: qr }} />
          </div>
          <Clock />
        </div>
      </header>

      <div aria-hidden className="relative h-10 shrink-0 overflow-hidden text-primary">
        <span className="absolute inset-x-0 top-1/2 border-t-2 border-dashed border-input" />
        <span className="tv-cut absolute top-0">
          <Scissors className="h-10 w-16" />
        </span>
      </div>

      <div className={`grid flex-1 content-start gap-6 md:min-h-0 md:content-stretch md:gap-10 ${long ? "md:grid-cols-[2fr_3fr]" : "md:grid-cols-[3fr_2fr]"}`}>
        <section aria-live="polite" className="flex min-h-0 flex-col gap-3 md:gap-4">
          <h2 className="text-xl font-semibold md:text-3xl">{t("serving")}</h2>
          <ul className={`grid content-start gap-3 md:gap-4 ${crowded ? "md:grid-cols-2" : ""}`}>
            {board.serving.map((e) => (
              <li key={e.number} className={`tv-serving flex min-w-0 items-center gap-4 rounded-3xl bg-primary p-4 text-primary-foreground ${crowded ? "md:gap-4 md:p-3" : "md:gap-8 md:p-6"}`}>
                <span className={`flex size-20 shrink-0 items-center justify-center rounded-2xl bg-background text-4xl font-bold text-primary tabular-nums ${crowded ? "md:size-16 md:text-4xl" : "md:size-32 md:text-7xl"}`}>{e.number}</span>
                <span className={`min-w-0 flex-1 truncate text-4xl font-bold ${crowded ? "md:text-4xl" : long ? "md:text-6xl" : "md:text-7xl"}`}>{e.name}</span>
                {!crowded && !long && <Scissors className="hidden h-14 w-24 shrink-0 sm:block md:h-20 md:w-32" />}
              </li>
            ))}
          </ul>
          {board.serving.length === 0 && (
            <div className="flex flex-col items-center gap-4 rounded-3xl border-2 border-dashed border-input py-10">
              <Scissors className="h-20 w-32 text-primary" />
              {board.waiting.length === 0 && <p className="text-xl text-muted-foreground md:text-3xl">{t("empty")}</p>}
            </div>
          )}
        </section>

        <section className="flex min-h-0 flex-col gap-3 md:gap-4">
          <h2 className="flex items-center justify-between gap-3 text-xl font-semibold md:text-3xl">
            {t("next")}
            <span className="rounded-full bg-accent px-4 py-1 text-base md:text-2xl">{t("waitingCount", { count: board.waiting.length })}</span>
          </h2>
          <TvWaiting entries={board.waiting} />
        </section>
      </div>
    </main>
  );
}
