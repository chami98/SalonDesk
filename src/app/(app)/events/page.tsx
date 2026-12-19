import { PartyPopper } from "lucide-react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { createEventAction } from "@/app/_actions/events";
import { db } from "@/db";
import { KINDS, listEvents } from "@/domain/events";
import { formatLkr } from "@/domain/money";
import { requireWorkspace } from "@/domain/session";
import { EmptyState } from "@/ui/empty-state";
import { Badge, Disclosure, Field, PageTitle, SelectField } from "@/ui/fields";
import { ActionForm } from "@/ui/form";
import { formatDate } from "@/lib/format";

export default async function EventsPage() {
  const workspace = await requireWorkspace("events.manage");
  const t = await getTranslations();
  const locale = await getLocale();
  const events = await listEvents(workspace);
  const branches = await db.forContext(workspace.ctx, (tx) => tx.branch.findMany({ where: { active: true }, orderBy: { createdAt: "asc" } }));
  return (
    <div className="flex flex-col gap-3">
      <PageTitle>{t("more.events")}</PageTitle>
      {events.length === 0 && <EmptyState icon={PartyPopper} title={t("events.none")} body={t("events.noneBody")} />}
      <ul className="divide-y rounded-xl border bg-card shadow-card empty:hidden">
        {events.map((e) => (
          <li key={e.id}>
            <Link href={`/events/${e.id}`} className="flex min-h-16 items-center gap-2 px-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{e.customer}</span>
                <span className="text-sm text-muted-foreground">{formatDate(e.date, locale)} · {t(`events.kind.${e.kind}`)}</span>
              </span>
              <Badge>{t(`events.status.${e.status}`)}</Badge>
              <span className="text-sm font-semibold">{formatLkr(BigInt(e.totals.total))}</span>
            </Link>
          </li>
        ))}
      </ul>
      <Disclosure summary={t("events.new")} open={events.length === 0}>
        <ActionForm action={createEventAction} submit={t("events.create")}>
          <SelectField label={t("events.occasion")} name="kind" options={KINDS.map((k) => ({ value: k, label: t(`events.kind.${k}`) }))} />
          <Field label={t("booking.date")} name="date" type="date" required />
          <Field label={t("booking.customerName")} name="name" required maxLength={80} />
          <Field label={t("booking.phone")} name="phone" inputMode="tel" required />
          <Field label={t("events.venue")} name="venue" maxLength={200} />
          <SelectField label={t("week.branch")} name="branchId" options={branches.map((b) => ({ value: b.id, label: b.name }))} />
        </ActionForm>
      </Disclosure>
    </div>
  );
}
