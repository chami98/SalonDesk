import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { tvBoard } from "@/domain/queue";
import { AutoRefresh } from "@/ui/auto-refresh";
import { Scissors } from "@/ui/scissors";

export const metadata: Metadata = { robots: { index: false }, referrer: "no-referrer" };

export default async function TvPage({ params }: { params: Promise<{ token: string }> }) {
  const board = await tvBoard((await params).token);
  if (!board) notFound();
  const t = await getTranslations("queue");
  return (
    <main className="flex min-h-dvh flex-col gap-6 p-4 lg:p-10">
      <AutoRefresh seconds={10} />
      <h1 className="flex items-center gap-4 text-2xl font-semibold lg:text-4xl">
        <span aria-hidden className="tv-live size-3 shrink-0 rounded-full bg-primary lg:size-4" />
        {board.salon} · {board.branch}
      </h1>
      <div aria-hidden className="relative h-10 overflow-hidden text-primary">
        <span className="absolute inset-x-0 top-1/2 border-t-2 border-dashed border-input" />
        <span className="tv-cut absolute top-0 bg-background px-1">
          <Scissors className="h-10 w-16" />
        </span>
      </div>
      <div className="grid flex-1 content-start gap-6 md:grid-cols-2">
        <section aria-live="polite">
          <h2 className="mb-3 text-xl font-medium lg:text-3xl">{t("serving")}</h2>
          <ul className="flex flex-col gap-3">
            {board.serving.map((e) => (
              <li key={e.number} className="tv-serving rounded-xl bg-primary p-4 text-4xl font-bold text-primary-foreground lg:text-6xl">
                <span className="flex items-center justify-between gap-4">
                  #{e.number} {e.name}
                  <Scissors className="h-10 w-16 shrink-0 lg:h-14 lg:w-24" />
                </span>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2 className="mb-3 text-xl font-medium lg:text-3xl">{t("next")}</h2>
          <ul className="flex flex-col gap-3">
            {board.waiting.slice(0, 8).map((e, i) => (
              <li key={e.number} style={{ animationDelay: `${i * 90}ms` }} className="tv-next rounded-xl border p-3 text-3xl lg:text-4xl">#{e.number} {e.name}</li>
            ))}
          </ul>
          {board.waiting.length === 0 && board.serving.length === 0 && (
            <div className="flex flex-col items-center gap-6 py-10">
              <Scissors className="h-24 w-40 text-primary" />
              <p className="text-2xl">{t("empty")}</p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
