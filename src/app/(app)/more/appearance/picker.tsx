"use client";

import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { Button } from "@/ui/button";

const noop = () => () => {};

export function ThemePicker() {
  const t = useTranslations("theme");
  const { theme, setTheme } = useTheme();
  // The stored theme is only known in the browser.
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  return (
    <div className="flex flex-col gap-2">
      {(["light", "dark", "bold", "system"] as const).map((v) => {
        const active = mounted && theme === v;
        return (
          <Button key={v} variant={active ? "default" : "outline"} aria-pressed={active} onClick={() => setTheme(v)}>
            {t(v)}
          </Button>
        );
      })}
    </div>
  );
}
