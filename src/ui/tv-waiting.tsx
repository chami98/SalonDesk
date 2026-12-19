"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

const ROW = 4.5;
const GAP = 0.6;
const COLUMN = 20;
const PAGE_SECONDS = 8;

/**
 * The waiting list on a screen nobody can scroll: as many columns and rows as
 * fit, and if that is still not enough, the pages take turns. Phones just scroll.
 */
export function TvWaiting({ entries }: { entries: { number: number; name: string }[] }) {
  const t = useTranslations("queue");
  const box = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ rows: number; columns: number } | null>(null);
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    const element = box.current!;
    const measure = () => {
      if (window.innerWidth < 768) return setFit(null);
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      const count = (size: number, each: number) => Math.max(1, Math.floor((size + GAP * rem) / ((each + GAP) * rem)));
      setFit({ rows: count(element.clientHeight, ROW), columns: count(element.clientWidth, COLUMN) });
    };
    const watch = new ResizeObserver(measure);
    watch.observe(element);
    const timer = setInterval(() => setTurn((n) => n + 1), PAGE_SECONDS * 1000);
    return () => {
      watch.disconnect();
      clearInterval(timer);
    };
  }, []);

  const size = fit ? fit.rows * fit.columns : entries.length;
  const pages = Math.max(1, Math.ceil(entries.length / Math.max(1, size)));
  const from = (turn % pages) * size;
  const shown = entries.slice(from, from + size);
  // A short list keeps wide cards instead of being split into narrow columns.
  const columns = fit ? Math.max(1, Math.min(fit.columns, Math.ceil(shown.length / fit.rows))) : 1;

  return (
    <>
      <div ref={box} className="min-h-0 flex-1 md:overflow-hidden">
        <ol
          className="grid content-start"
          style={{
            gap: `${GAP}rem`,
            gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
            ...(fit && { gridTemplateRows: `repeat(${fit.rows}, ${ROW}rem)`, gridAutoFlow: "column" }),
          }}
        >
          {shown.map((e, i) => (
            <li key={e.number} style={{ animationDelay: `${Math.min(i, 12) * 60}ms`, height: `${ROW}rem` }} className="tv-next flex items-center gap-3 rounded-2xl border bg-card p-2 shadow-card">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-accent text-2xl font-bold tabular-nums md:size-14 md:text-3xl">{e.number}</span>
              <span className="min-w-0 truncate text-2xl font-medium md:text-3xl">{e.name}</span>
            </li>
          ))}
        </ol>
      </div>
      {pages > 1 && <p role="status" className="text-center text-lg text-muted-foreground md:text-2xl">{t("showing", { from: from + 1, to: from + shown.length, total: entries.length })}</p>}
    </>
  );
}
