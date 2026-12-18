"use client";

import { WifiOff } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useStore } from "@/offline/store";
import type { Names, SnapBooking, Snapshot } from "@/offline/types";
import { formatLkr } from "@/domain/money";
import { Button } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";

export const money = (cents: number) => formatLkr(BigInt(cents));

export function useName() {
  const locale = useLocale();
  return (x: Names) => (locale === "si" ? x.nameSi : locale === "ta" ? x.nameTa : null) || x.nameEn;
}

/** Loading, first-load failure and ready states for screens that read the local copy. */
export function WithData({ children }: { children: (data: Snapshot) => React.ReactNode }) {
  const t = useTranslations("common");
  const { data, state, refresh } = useStore();
  if (data) return <>{children(data)}</>;
  if (state === "error") {
    return (
      <div className="flex flex-col items-center gap-3">
        <EmptyState icon={WifiOff} title={t("offline")} body={t("needFirstLoad")} />
        <Button onClick={() => void refresh()}>{t("tryAgain")}</Button>
      </div>
    );
  }
  return (
    <div role="status" className="flex flex-col gap-3">
      <span className="sr-only">{t("loading")}</span>
      <div className="h-10 animate-pulse rounded-md bg-secondary" />
      <div className="h-48 animate-pulse rounded-xl bg-secondary" />
    </div>
  );
}

export function customerLabel(data: Snapshot, booking: SnapBooking, fallback: string) {
  const c = data.customers.find((x) => x.id === booking.customerId);
  return c?.name || c?.phone || fallback;
}
