import { CalendarDays } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { db } from "@/db";
import { can } from "@/domain/permissions";
import { requireWorkspace } from "@/domain/session";
import { EmptyState } from "@/ui/empty-state";
import { Checklist } from "@/ui/panels/checklist";

export default async function TodayPage() {
  const { ctx, role } = await requireWorkspace("today.view");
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
      {can(role, "salon.manage") && <Checklist ctx={ctx} />}
      <EmptyState icon={CalendarDays} title={t("today.emptyTitle")} body={t("today.emptyBody")} />
    </div>
  );
}
