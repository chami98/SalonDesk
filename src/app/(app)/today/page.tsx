import { CalendarDays } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { db } from "@/db";
import { requireWorkspace } from "@/domain/session";
import { EmptyState } from "@/ui/empty-state";

export default async function TodayPage() {
  const { ctx } = await requireWorkspace("today.view");
  const t = await getTranslations();
  const branches = await db.forContext(ctx, (tx) =>
    tx.branch.findMany({ where: { active: true }, orderBy: { createdAt: "asc" } }),
  );
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">{t("nav.today")}</h1>
      <ul className="flex flex-wrap gap-2">
        {branches.map((b) => (
          <li key={b.id} className="rounded-full bg-secondary px-3 py-1 text-sm">{b.name}</li>
        ))}
      </ul>
      <EmptyState icon={CalendarDays} title={t("today.emptyTitle")} body={t("today.emptyBody")} />
    </div>
  );
}
