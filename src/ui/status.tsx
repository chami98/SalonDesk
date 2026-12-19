import { useTranslations } from "next-intl";
import type { BookingStatus } from "@/generated/prisma/enums";
import { Badge, type Tone } from "./badge";

/** One colour per booking status, always shown with its name so colour is never the only cue. */
export const statusStyle: Record<BookingStatus, { tone: Tone; block: string }> = {
  BOOKED: { tone: "info", block: "border-info bg-info/10" },
  CONFIRMED: { tone: "accent", block: "border-primary bg-primary/10" },
  ARRIVED: { tone: "warning", block: "border-warning bg-warning/12" },
  IN_SERVICE: { tone: "warning", block: "border-warning bg-warning/20" },
  DONE: { tone: "success", block: "border-success bg-success/10" },
  NO_SHOW: { tone: "danger", block: "border-destructive bg-destructive/10" },
  CANCELLED: { tone: "neutral", block: "border-input bg-secondary" },
};

export function StatusPill({ status }: { status: BookingStatus }) {
  const t = useTranslations("status");
  return <Badge tone={statusStyle[status].tone}>{t(status)}</Badge>;
}
