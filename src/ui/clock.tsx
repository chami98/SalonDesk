"use client";

import { useLocale } from "next-intl";
import { useSyncExternalStore } from "react";
import { DISPLAY_LOCALES } from "@/lib/format";

const everySecond = (changed: () => void) => {
  const timer = setInterval(changed, 1000);
  return () => clearInterval(timer);
};

/** The salon's wall clock, in Sri Lankan time whatever the TV is set to. */
export function Clock() {
  const locale = DISPLAY_LOCALES[useLocale() as keyof typeof DISPLAY_LOCALES];
  const read = (options: Intl.DateTimeFormatOptions) => () => new Intl.DateTimeFormat(locale, { timeZone: "Asia/Colombo", ...options }).format(Date.now());
  // Empty on the server, so the first render always matches.
  const time = useSyncExternalStore(everySecond, read({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" }), () => "");
  const date = useSyncExternalStore(everySecond, read({ weekday: "long", day: "numeric", month: "long" }), () => "");
  return (
    <div className="text-right">
      <p className="text-3xl font-bold tabular-nums lg:text-6xl">{time}</p>
      <p className="text-sm text-muted-foreground lg:text-xl">{date}</p>
    </div>
  );
}
