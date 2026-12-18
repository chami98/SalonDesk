import { CalendarDays } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { requireWorkspace } from "@/domain/session";
import { EmptyState } from "@/ui/empty-state";

export default async function CalendarPage() {
  await requireWorkspace("calendar.view");
  const t = await getTranslations();
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">{t("nav.calendar")}</h1>
      <EmptyState
        icon={CalendarDays}
        title={t("calendar.emptyTitle")}
        body={t("placeholder.body")}
        action={{ href: "/today", label: t("placeholder.action") }}
      />
    </div>
  );
}
