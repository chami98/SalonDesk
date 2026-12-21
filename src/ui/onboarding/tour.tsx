"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { finishTour } from "@/app/_actions/onboarding";
import { useStore } from "@/offline/store";
import { Button } from "@/ui/button";

/** Elements marked `data-tour="…"`. Ones a role cannot see are left out. */
const stops = ["actions", "calendar", "bill", "customers", "more", "sync", "account"] as const;
type Stop = (typeof stops)[number];

const find = (stop: Stop) =>
  [...document.querySelectorAll<HTMLElement>(`[data-tour="${stop}"]`)].find((el) => el.getClientRects().length > 0);

/** A short walk round the dashboard. A native dialog, so focus stays in it and Escape skips. */
export function Tour({ replay }: { replay: boolean }) {
  const t = useTranslations("tour");
  const router = useRouter();
  const ready = Boolean(useStore().data);
  const [list, setList] = useState<Stop[]>([]);
  const [at, setAt] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const spot = useRef<HTMLDivElement>(null);
  const stop = list[at];

  // Today's buttons only exist once the salon's data is on the device.
  useEffect(() => {
    if (!ready) return;
    const frame = requestAnimationFrame(() => setList(stops.filter((s) => find(s))));
    return () => cancelAnimationFrame(frame);
  }, [ready]);

  const place = useCallback(() => {
    const target = stop && find(stop);
    const box = card.current;
    if (!target || !box || !spot.current) return;
    const r = target.getBoundingClientRect();
    // A little room round the target, without leaving the screen.
    const edge = { top: Math.max(r.top - 4, 0), left: Math.max(r.left - 4, 0), right: Math.min(r.right + 4, window.innerWidth), bottom: Math.min(r.bottom + 4, window.innerHeight) };
    Object.assign(spot.current.style, { top: `${edge.top}px`, left: `${edge.left}px`, width: `${edge.right - edge.left}px`, height: `${edge.bottom - edge.top}px` });
    const { offsetWidth: w, offsetHeight: h } = box;
    const max = (n: number, limit: number) => Math.min(Math.max(n, 12), limit - 12);
    // Below if it fits, else above, else beside (the sidebar is as tall as the screen).
    const below = r.bottom + 12 + h <= window.innerHeight;
    const above = r.top - 12 - h >= 0;
    box.style.top = `${below ? r.bottom + 12 : above ? r.top - 12 - h : max(r.top, window.innerHeight - h)}px`;
    box.style.left = `${below || above ? max(r.left, window.innerWidth - w) : max(r.right + 12, window.innerWidth - w)}px`;
  }, [stop]);

  useLayoutEffect(() => {
    if (!stop) return;
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
    find(stop)?.scrollIntoView({ block: "nearest" });
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [stop, place]);

  if (!stop) return null;

  async function end() {
    setList([]);
    // Offline, it is offered again next time.
    await finishTour().catch(() => {});
    if (replay) router.replace("/today");
  }
  const last = at === list.length - 1;

  return (
    <dialog
      ref={dialog}
      aria-labelledby="tour-title"
      aria-describedby="tour-body"
      onCancel={(e) => { e.preventDefault(); void end(); }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-transparent p-0 text-foreground backdrop:bg-transparent print:hidden"
    >
      <div ref={spot} aria-hidden className="fixed rounded-lg border-2 border-primary shadow-[0_0_0_200vmax_rgb(0_0_0/0.7)] transition-[top,left,width,height] duration-200 motion-reduce:transition-none" />
      <div ref={card} className="fixed flex w-[min(20rem,calc(100vw-1.5rem))] flex-col gap-2 rounded-xl border bg-card p-4 shadow-overlay">
        <p className="text-sm text-muted-foreground">{t("count", { n: at + 1, total: list.length })}</p>
        <h2 id="tour-title" className="text-lg font-semibold">{t(`${stop}`)}</h2>
        <p id="tour-body" className="text-sm">{t(`${stop}Body`)}</p>
        <div className="flex flex-wrap items-center gap-2">
          {!last && <Button type="button" variant="ghost" onClick={end}>{t("skip")}</Button>}
          <span className="flex-1" />
          {at > 0 && <Button type="button" variant="outline" onClick={() => setAt(at - 1)}>{t("back")}</Button>}
          <Button type="button" onClick={() => (last ? void end() : setAt(at + 1))}>{last ? t("finish") : t("next")}</Button>
        </div>
      </div>
    </dialog>
  );
}
