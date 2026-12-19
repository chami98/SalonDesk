import { getLocale, getTranslations } from "next-intl/server";
import { closedAction, closureAction, holidayAction, importAction, nekathAction, removeDayAction } from "@/app/_actions/special-days";
import { can } from "@/domain/permissions";
import { requireWorkspace } from "@/domain/session";
import { specialDays } from "@/domain/special-days";
import { fromMinutes } from "@/lib/time";
import { CheckField, Field, PageTitle, Section, SelectField } from "@/ui/fields";
import { ActionButton, ActionForm } from "@/ui/form";
import { formatDate } from "@/lib/format";


export default async function HolidaysPage() {
  const workspace = await requireWorkspace("branch.manage");
  const t = await getTranslations();
  const locale = await getLocale();
  const data = await specialDays(workspace);
  const owner = can(workspace.role, "salon.manage");
  const everyBranch = workspace.ctx.branchIds === "*";
  const remove = (kind: "holiday" | "closure" | "nekath", id: string) => (
    <ActionButton variant="ghost" confirm={t("common.confirmRemove")} action={removeDayAction.bind(null, kind, id)}>{t("common.remove")}</ActionButton>
  );
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{t("more.holidays")}</PageTitle>

      <Section title={t("special.closures")}>
        <ul className="divide-y">
          {data.closures.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 py-1">
              <span>{formatDate(c.fromDate, locale)} – {formatDate(c.toDate, locale)} · {c.reason} · {data.branches.find((b) => b.id === c.branchId)?.name ?? t("special.allBranches")}</span>
              {remove("closure", c.id)}
            </li>
          ))}
        </ul>
        <ActionForm action={closureAction} submit={t("special.close")} resetOnSuccess>
          <SelectField label={t("week.branch")} name="branchId" options={[
            ...(everyBranch ? [{ value: "", label: t("special.allBranches") }] : []),
            ...data.branches.filter((b) => everyBranch || workspace.ctx.branchIds.includes(b.id)).map((b) => ({ value: b.id, label: b.name })),
          ]} />
          <Field label={t("week.from")} name="from" type="date" required />
          <Field label={t("week.to")} name="to" type="date" required />
          <Field label={t("special.reason")} name="reason" required maxLength={80} />
        </ActionForm>
      </Section>

      <Section title={t("special.holidays")}>
        <p className="text-sm text-muted-foreground">{t("special.check")}</p>
        {owner && <ActionButton action={importAction}>{t("special.import")}</ActionButton>}
        <ul className="divide-y">
          {data.holidays.map((h) => (
            <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-1">
              <span>{formatDate(h.date, locale)} · {h.name}{h.closed && <strong> · {t("special.closed")}</strong>}</span>
              {owner && (
                <span className="flex gap-1">
                  <ActionButton variant="ghost" action={closedAction.bind(null, h.id, !h.closed)}>{h.closed ? t("special.open") : t("special.close")}</ActionButton>
                  {remove("holiday", h.id)}
                </span>
              )}
            </li>
          ))}
        </ul>
        {owner && (
          <ActionForm action={holidayAction} submit={t("common.add")} resetOnSuccess>
            <Field label={t("booking.date")} name="date" type="date" required />
            <Field label={t("special.name")} name="name" required maxLength={80} />
            <CheckField label={t("special.closedThen")} name="closed" />
          </ActionForm>
        )}
      </Section>

      {owner && (
        <Section title={t("special.nekath")}>
          <p className="text-sm text-muted-foreground">{t("special.nekathHint")}</p>
          <ul className="divide-y">
            {data.times.map((n) => (
              <li key={n.id} className="flex items-center justify-between gap-2 py-1">
                <span>{formatDate(n.date, locale)} {fromMinutes(n.minutes)} · {n.label}</span>
                {remove("nekath", n.id)}
              </li>
            ))}
          </ul>
          <ActionForm action={nekathAction} submit={t("common.add")} resetOnSuccess>
            <Field label={t("booking.date")} name="date" type="date" required />
            <Field label={t("special.time")} name="time" type="time" required />
            <Field label={t("special.name")} name="label" required maxLength={60} />
          </ActionForm>
        </Section>
      )}
    </div>
  );
}
