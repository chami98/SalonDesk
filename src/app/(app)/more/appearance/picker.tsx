"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useState, useSyncExternalStore } from "react";
import { themeNames } from "@/config/appearance";
import { Button } from "@/ui/button";
import { savePublicTheme } from "./actions";

const noop = () => () => {};

/** The theme's own colours: its class scopes the CSS variables to this preview. */
function Swatch({ name }: { name: (typeof themeNames)[number] }) {
  return (
    <span aria-hidden className={`${name} flex size-8 shrink-0 items-center justify-center rounded-full border border-input bg-background`}>
      <span className="size-4 rounded-full bg-primary" />
    </span>
  );
}

export function ThemePicker({ forSalon }: { forSalon: boolean }) {
  const t = useTranslations("theme");
  const { theme, setTheme } = useTheme();
  // The stored theme is only known in the browser.
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const tAll = useTranslations();

  async function choose(name: string) {
    setTheme(name);
    setMessage(null);
    if (!forSalon) return;
    const r = await savePublicTheme(name).catch(() => ({ ok: false }));
    setMessage(r.ok ? { ok: true, text: t("publicSaved") } : { ok: false, text: tAll("public.loadFailed") });
  }
  return (
    <div className="flex flex-col gap-3">
    {forSalon && <p className="text-muted-foreground">{t("publicHint")}</p>}
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {[...themeNames, "system" as const].map((v) => {
        const active = mounted && theme === v;
        return (
          <Button key={v} variant="outline" aria-pressed={active} className="min-h-14 justify-start gap-3 aria-pressed:border-2 aria-pressed:border-primary" onClick={() => void choose(v)}>
            {v === "system" ? (
              <span className="flex shrink-0 -space-x-3">
                <Swatch name="light" />
                <Swatch name="dark" />
              </span>
            ) : (
              <Swatch name={v} />
            )}
            <span className="flex-1 text-left">{t(v)}</span>
            {active && <Check aria-hidden className="size-5 text-primary" />}
          </Button>
        );
      })}
    </div>
    {message && <p role={message.ok ? "status" : "alert"} className={message.ok ? "text-primary" : "text-destructive"}>{message.text}</p>}
    </div>
  );
}
