"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { cancel, getManagedSlots, reschedule } from "@/app/_actions/public";
import { colomboDate } from "@/lib/time";
import { Button } from "@/ui/button";
import { SlotPicker } from "@/ui/public/slot-picker";

export function ManageActions({ token }: { token: string }) {
  const t = useTranslations();
  const [mode, setMode] = useState<"none" | "move" | "cancel">("none");
  const [date, setDate] = useState(colomboDate());
  const [start, setStart] = useState<number | null>(null);
  const [error, setError] = useState("");

  return (
    <div className="flex flex-col gap-3">
      {mode !== "move" && <Button variant="outline" onClick={() => setMode("move")}>{t("public.reschedule")}</Button>}
      {mode === "move" && (
        <>
          <SlotPicker
            date={date}
            onDate={(d) => { setDate(d); setStart(null); }}
            value={start}
            onPick={setStart}
            dependsOn={token}
            load={async (d) => {
              const r = await getManagedSlots(token, d).catch(() => null);
              return r?.ok ? r.value : null;
            }}
          />
          <Button
            size="lg"
            disabled={start === null}
            onClick={async () => {
              const r = await reschedule(token, date, start!);
              if (r.ok) window.location.reload();
              else setError(t(r.error === "clash" ? "public.taken" : `errors.${r.error}`));
            }}
          >
            {t("public.confirm")}
          </Button>
        </>
      )}
      <Button
        variant={mode === "cancel" ? "destructive" : "ghost"}
        onClick={async () => {
          if (mode !== "cancel") return setMode("cancel");
          const r = await cancel(token);
          if (r && !r.ok) setError(t(`errors.${r.error}`));
        }}
      >
        {mode === "cancel" ? t("booking.confirmAgain") : t("booking.mark.CANCELLED")}
      </Button>
      {error && <p role="alert" className="text-destructive">{error}</p>}
    </div>
  );
}
