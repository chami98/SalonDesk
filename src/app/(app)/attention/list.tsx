"use client";

import { CheckCircle2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { timeLabel } from "@/lib/time";
import { useStore } from "@/offline/store";
import { Button } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { formatDate } from "@/lib/format";

/** Changes made on this device that the server could not accept. */
export function Attention() {
  const t = useTranslations();
  const locale = useLocale();
  const { failed, pending, discard, refresh } = useStore();
  const [confirm, setConfirm] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-3xl font-semibold">{t("sync.attention")}</h1>
      <Button variant="outline" onClick={() => void refresh()}>{t("sync.now")}</Button>
      {pending > 0 && <p role="status">{t("sync.waiting", { n: pending })}</p>}
      {failed.length === 0 && <EmptyState icon={CheckCircle2} title={t("sync.allGood")} body={t("sync.allGoodBody")} />}
      {failed.map((f) => (
        <div key={f.opId} className="flex flex-col gap-2 rounded-xl border p-3">
          <p className="font-medium">{t(`sync.type.${f.type.replace(".", "_")}`)}</p>
          <p className="text-destructive">{t(`errors.${f.error}`)}</p>
          <p className="text-sm text-muted-foreground">
            {formatDate(f.at, locale)} {timeLabel(f.at)}
            {"startsAt" in f.payload && ` → ${formatDate(f.payload.startsAt, locale)} ${timeLabel(f.payload.startsAt)}`}
          </p>
          <Button
            variant={confirm === f.opId ? "destructive" : "outline"}
            onClick={() => (confirm === f.opId ? discard(f.opId) : setConfirm(f.opId))}
          >
            {confirm === f.opId ? t("common.confirmRemove") : t("sync.discard")}
          </Button>
        </div>
      ))}
    </div>
  );
}
