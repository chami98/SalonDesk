"use client";

import { useTranslations } from "next-intl";
import type { Snapshot } from "@/offline/types";

export function DayNotes({ data, date, branchId }: { data: Snapshot; date: string; branchId: string }) {
  const t = useTranslations("special");
  const notes = (data.dayNotes ?? []).filter((n) => n.date === date && (!n.branchId || n.branchId === branchId));
  if (!notes.length) return null;
  return (
    <ul className="rounded-xl border bg-card shadow-card px-3 py-2 text-sm" aria-label={t("thisDay")}>
      {notes.map((n, i) => (
        <li key={i}>
          {n.text}
          {n.closed && <strong> · {t("closed")}</strong>}
        </li>
      ))}
    </ul>
  );
}
