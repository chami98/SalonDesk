"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { addDays, atMinutes, colomboDate, fromMinutes } from "@/lib/time";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";

/** Next two weeks as chips, plus a date box for later, then the free times. */
export function SlotPicker(props: {
  date: string;
  onDate: (d: string) => void;
  value: number | null;
  onPick: (start: number) => void;
  load: (date: string) => Promise<number[] | null>;
  /** Changes when the choice of services or stylist changes. */
  dependsOn: string;
}) {
  const t = useTranslations("public");
  const locale = useLocale();
  const { date, load, dependsOn } = props;
  const [result, setResult] = useState<{ key: string; slots: number[] | null }>({ key: "", slots: null });
  const key = `${date}|${dependsOn}`;
  useEffect(() => {
    let stale = false;
    load(date).then((slots) => !stale && setResult({ key, slots }));
    return () => {
      stale = true;
    };
    // `load` is recreated each render; `key` captures what it depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const today = colomboDate();
  const slots = result.key === key ? result.slots : undefined;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2 overflow-x-auto pb-1">
        {Array.from({ length: 14 }, (_, i) => addDays(today, i)).map((d) => (
          <button
            key={d}
            type="button"
            data-date={d}
            aria-pressed={d === date}
            onClick={() => props.onDate(d)}
            className={cn("flex min-h-14 w-14 shrink-0 flex-col items-center justify-center rounded-md border", d === date && "bg-primary text-primary-foreground")}
          >
            <span className="text-xs">{new Intl.DateTimeFormat(locale, { timeZone: "Asia/Colombo", weekday: "short" }).format(atMinutes(d, 720))}</span>
            <span className="font-semibold">{Number(d.slice(8))}</span>
          </button>
        ))}
      </div>
      <input type="date" aria-label={t("otherDate")} value={date} min={today} max={addDays(today, 60)} onChange={(e) => e.target.value && props.onDate(e.target.value)} className="h-12 rounded-md border border-input bg-transparent px-3" />
      {slots === undefined && <p role="status">{t("finding")}</p>}
      {slots === null && <p role="alert" className="text-destructive">{t("loadFailed")}</p>}
      {slots?.length === 0 && <p role="status" className="text-muted-foreground">{t("noTimes")}</p>}
      <div className="grid grid-cols-4 gap-2" data-testid="slots">
        {slots?.map((s) => (
          <Button key={s} type="button" variant={props.value === s ? "default" : "outline"} aria-pressed={props.value === s} onClick={() => props.onPick(s)}>
            {fromMinutes(s)}
          </Button>
        ))}
      </div>
    </div>
  );
}
