import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { saveBranch, saveHours, toggleBranch } from "@/app/_actions/setup";
import { db } from "@/db";
import { can } from "@/domain/permissions";
import { requireWorkspace } from "@/domain/session";
import { PageTitle, Section } from "@/ui/fields";
import { ActionButton, ActionForm } from "@/ui/form";
import { BranchForm } from "@/ui/panels/branch";
import { WeekFields } from "@/ui/panels/week";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { ctx, role } = await requireWorkspace("branch.manage");
  const { id } = await params;
  const t = await getTranslations();
  const branch = /^[0-9a-f-]{36}$/.test(id)
    ? await db.forContext(ctx, (tx) => tx.branch.findUnique({ where: { id }, include: { hours: true } }))
    : null;
  if (!branch) notFound();
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{branch.name}</PageTitle>
      <Section title={t("branch.details")}>
        <BranchForm action={saveBranch.bind(null, branch.id)} values={branch} submit={t("common.save")} />
      </Section>
      <Section title={t("branch.hours")}>
        <ActionForm action={saveHours.bind(null, branch.id)} submit={t("common.save")}>
          <WeekFields days={branch.hours.map((h) => ({ weekday: h.weekday, from: h.openMin, to: h.closeMin }))} />
        </ActionForm>
      </Section>
      {can(role, "salon.manage") && (
        <ActionButton
          action={toggleBranch.bind(null, branch.id, !branch.active)}
          confirm={branch.active ? t("branch.confirmDeactivate") : undefined}
        >
          {branch.active ? t("common.deactivate") : t("common.activate")}
        </ActionButton>
      )}
    </div>
  );
}
