"use client";

import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { setLocale } from "@/app/actions";
import { localeNames, locales } from "@/i18n/config";
import { Button } from "./button";

export function LanguageSwitcher() {
  const current = useLocale();
  const t = useTranslations("common");
  const [pending, start] = useTransition();
  return (
    <div role="group" aria-label={t("language")} className="flex flex-wrap justify-center gap-2">
      {locales.map((l) => (
        <Button
          key={l}
          lang={l}
          variant={l === current ? "default" : "outline"}
          aria-pressed={l === current}
          disabled={pending}
          onClick={() => start(() => setLocale(l))}
        >
          {localeNames[l]}
        </Button>
      ))}
    </div>
  );
}
