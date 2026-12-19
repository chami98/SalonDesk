import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { addLeaveAction, invite, removeLeaveAction, saveStaffAction, saveWorkingDays, toggleStaff } from "@/app/_actions/setup";
import { db } from "@/db";
import { requireWorkspace } from "@/domain/session";
import { listStaff } from "@/domain/staff";
import { colomboDate } from "@/lib/time";
import { Field, PageTitle, Section } from "@/ui/fields";
import { ActionButton, ActionForm } from "@/ui/form";
import { StaffFields } from "@/ui/panels/staff-fields";
import { WeekFields } from "@/ui/panels/week";
import { formatDate } from "@/lib/format";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireWorkspace("staff.manage");
  const { id } = await params;
  const t = await getTranslations();
  const locale = await getLocale();
  const staff = (await listStaff(actor)).find((s) => s.id === id);
  if (!staff) notFound();
  const { branches, titles, leaves } = await db.forContext(actor.ctx, async (tx) => ({
    branches: await tx.branch.findMany({ where: { active: true }, orderBy: { createdAt: "asc" } }),
    titles: await tx.jobTitle.findMany({ orderBy: { name: "asc" } }),
    leaves: await tx.leave.findMany({ where: { staffId: id, toDate: { gte: new Date(colomboDate()) } }, orderBy: { fromDate: "asc" } }),
  }));
  const readOnly = actor.role !== "OWNER" && (staff.role === "OWNER" || staff.role === "MANAGER");
  if (readOnly) {
    return (
      <div className="flex flex-col gap-4">
        <PageTitle>{staff.name}</PageTitle>
        <p>{t(`roles.${staff.role}`)}</p>
      </div>
    );
  }
  const own = branches.filter((b) => staff.branches.some((x) => x.branchId === b.id));
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{staff.name}</PageTitle>
      {!staff.membershipId && (staff.phone || staff.email) && staff.active && (
        <ActionButton variant="default" action={invite.bind(null, staff.id)}>
          {staff.invitedAt ? t("staff.inviteAgain") : t("staff.invite")}
        </ActionButton>
      )}
      <Section title={t("branch.details")}>
        <ActionForm action={saveStaffAction.bind(null, staff.id)} submit={t("common.save")}>
          <StaffFields values={staff} actorRole={actor.role} branches={branches} titles={titles} />
        </ActionForm>
      </Section>
      {own.length > 0 && (
        <Section title={t("staff.workingDays")}>
          <ActionForm action={saveWorkingDays.bind(null, staff.id)} submit={t("common.save")}>
            <WeekFields
              branches={own}
              days={staff.branches.flatMap((b) => b.days).map((d) => ({ weekday: d.weekday, from: d.startMin, to: d.endMin, branchId: d.branchId }))}
            />
          </ActionForm>
        </Section>
      )}
      <Section title={t("staff.leave")}>
        <ul>
          {leaves.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-2">
              <span>{formatDate(l.fromDate, locale)} → {formatDate(l.toDate, locale)} {l.note}</span>
              <ActionButton variant="ghost" confirm={t("common.confirmRemove")} action={removeLeaveAction.bind(null, staff.id, l.id)}>{t("common.remove")}</ActionButton>
            </li>
          ))}
        </ul>
        <ActionForm action={addLeaveAction.bind(null, staff.id)} submit={t("staff.addLeave")} resetOnSuccess>
          <Field label={t("week.from")} name="fromDate" type="date" required min={colomboDate()} />
          <Field label={t("week.to")} name="toDate" type="date" required min={colomboDate()} />
          <Field label={t("staff.note")} name="note" maxLength={120} />
        </ActionForm>
      </Section>
      {staff.role !== "OWNER" && (
        <ActionButton action={toggleStaff.bind(null, staff.id, !staff.active)} confirm={staff.active ? t("staff.confirmDeactivate") : undefined}>
          {staff.active ? t("common.deactivate") : t("common.activate")}
        </ActionButton>
      )}
    </div>
  );
}
