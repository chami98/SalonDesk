import { CalendarDays } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { db } from "@/db";
import { WEEKDAYS } from "@/domain/schedule";
import { requireWorkspace } from "@/domain/session";
import { colomboDate, fromMinutes } from "@/lib/time";
import { EmptyState } from "@/ui/empty-state";
import { PageTitle, Section } from "@/ui/fields";
import { formatDate } from "@/lib/format";

export default async function Page() {
  const { ctx } = await requireWorkspace();
  const t = await getTranslations();
  const locale = await getLocale();
  const me = await db.forContext(ctx, (tx) =>
    tx.staffProfile.findFirst({
      where: { membership: { userId: ctx.userId } },
      include: {
        branches: { include: { days: true, branch: true } },
        leaves: { where: { toDate: { gte: new Date(colomboDate()) } }, orderBy: { fromDate: "asc" } },
      },
    }),
  );
  const days = me?.branches.flatMap((b) => b.days.map((d) => ({ ...d, branch: b.branch.name }))) ?? [];
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{t("more.schedule")}</PageTitle>
      {days.length === 0 ? (
        <EmptyState icon={CalendarDays} title={t("schedule.empty")} body={t("schedule.emptyBody")} />
      ) : (
        <ul className="divide-y rounded-xl border bg-card shadow-card">
          {WEEKDAYS.map((w) => {
            const d = days.find((x) => x.weekday === w);
            return (
              <li key={w} className="flex min-h-12 flex-wrap items-center justify-between gap-2 px-4">
                <span className="font-medium">{t(`week.d${w}`)}</span>
                <span className="text-muted-foreground">
                  {d ? `${fromMinutes(d.startMin)} – ${fromMinutes(d.endMin)} · ${d.branch}` : t("schedule.off")}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {me && me.leaves.length > 0 && (
        <Section title={t("staff.leave")}>
          {me.leaves.map((l) => (
            <p key={l.id}>{formatDate(l.fromDate, locale)} → {formatDate(l.toDate, locale)}</p>
          ))}
        </Section>
      )}
    </div>
  );
}
