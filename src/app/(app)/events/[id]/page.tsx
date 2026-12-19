import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { detailsAction, lineAction, paidAction, removeLineAction, removeStageAction, stageAction, statusAction, suggestAction } from "@/app/_actions/events";
import { getEvent } from "@/domain/events";
import { formatLkr, toRupeeInput } from "@/domain/money";
import { can } from "@/domain/permissions";
import { requireWorkspace } from "@/domain/session";
import { fromMinutes } from "@/lib/time";
import { Button } from "@/ui/button";
import { Badge, CheckField, Disclosure, Field, PageTitle, Section, SelectField, TextArea } from "@/ui/fields";
import { ActionButton, ActionForm } from "@/ui/form";
import { formatDate, formatPhone } from "@/lib/format";

const iso = (d: Date) => d.toISOString().slice(0, 10);
const lkr = (c: number | bigint) => formatLkr(BigInt(c));

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const workspace = await requireWorkspace("events.manage");
  const e = await getEvent(workspace, (await params).id);
  if (!e) notFound();
  const t = await getTranslations();
  const locale = await getLocale();
  const open = e.status === "QUOTE" || e.status === "CONFIRMED";
  const staffName = (id: string | null) => e.staff.find((s) => s.id === id)?.name ?? t("events.noStaff");

  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{e.customer.name || formatPhone(e.customer.phone ?? "")}</PageTitle>
      <p>{t(`events.kind.${e.kind}`)} · {formatDate(e.date, locale)} · {formatPhone(e.customer.phone ?? "")} <Badge>{t(`events.status.${e.status}`)}</Badge></p>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline"><Link href={`/events/${e.id}/print?doc=quotation`}>{t("events.quotation")}</Link></Button>
        <Button asChild variant="outline"><Link href={`/events/${e.id}/print?doc=agreement`}>{t("events.agreement")}</Link></Button>
        {e.status === "QUOTE" && <ActionButton variant="default" action={statusAction.bind(null, e.id, "CONFIRMED")}>{t("events.confirm")}</ActionButton>}
        {e.status === "CONFIRMED" && <ActionButton confirm={t("events.sure")} action={statusAction.bind(null, e.id, "DONE")}>{t("events.done")}</ActionButton>}
        {open && can(workspace.role, "bill.void") && <ActionButton variant="ghost" confirm={t("events.sure")} action={statusAction.bind(null, e.id, "CANCELLED")}>{t("events.cancel")}</ActionButton>}
      </div>

      <Section title={t("events.timeline")}>
        <ul className="divide-y" data-testid="timeline">
          {e.lines.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-2 py-2">
              <span className="min-w-0">
                <span className="block font-medium">{l.person} · {l.description}{l.qty > 1 && ` × ${l.qty}`}</span>
                <span className="text-sm text-muted-foreground">
                  {formatDate(l.date, locale)}{l.startMin !== null && ` ${fromMinutes(l.startMin)}–${fromMinutes(l.startMin + l.durationMin)}`} · {staffName(l.staffId)}{l.atVenue && ` · ${t("events.atVenue")}`} · {lkr(l.qty * Number(l.unitCents))}
                </span>
              </span>
              {open && <ActionButton variant="ghost" confirm={t("common.confirmRemove")} action={removeLineAction.bind(null, e.id, l.id)}>{t("common.remove")}</ActionButton>}
            </li>
          ))}
        </ul>
        {open && (
          <Disclosure summary={t("events.addPerson")} open={e.lines.length === 0}>
            <ActionForm action={lineAction.bind(null, e.id)} submit={t("common.add")} resetOnSuccess>
              <Field label={t("events.person")} name="person" required maxLength={80} />
              <SelectField label={t("events.package")} name="packageId" options={[{ value: "", label: t("events.custom") }, ...e.packages.map((p) => ({ value: p.id, label: `${p.name} · ${lkr(p.priceCents)}` }))]} />
              <Field label={t("events.description")} name="description" maxLength={200} />
              <Field label={t("services.price")} name="price" inputMode="decimal" hint={t("events.priceHint")} />
              <Field label={t("events.qty")} name="qty" type="number" min={1} max={50} defaultValue={1} required />
              <SelectField label={t("booking.stylist")} name="staffId" options={[{ value: "", label: t("events.noStaff") }, ...e.staff.map((s) => ({ value: s.id, label: s.name }))]} />
              <Field label={t("booking.date")} name="date" type="date" defaultValue={iso(e.date)} required />
              <Field label={t("special.time")} name="time" type="time" />
              <Field label={t("services.duration")} name="duration" type="number" min={5} max={720} />
              <CheckField label={t("events.atVenue")} name="atVenue" />
            </ActionForm>
          </Disclosure>
        )}
      </Section>

      <Section title={t("events.money")}>
        <dl className="grid grid-cols-[1fr_auto] gap-x-3">
          <dt>{t("events.services")}</dt><dd>{lkr(e.totals.lines)}</dd>
          <dt>{t("events.travel")}</dt><dd>{lkr(e.totals.travel)}</dd>
          {e.totals.discount > 0 && (<><dt>{t("receipt.discount")}</dt><dd>-{lkr(e.totals.discount)}</dd></>)}
          <dt className="font-bold">{t("receipt.total")}</dt><dd className="font-bold" data-testid="event-total">{lkr(e.totals.total)}</dd>
          <dt>{t("receipt.paid")}</dt><dd>{lkr(e.totals.paid)}</dd>
          <dt className="font-semibold">{t("receipt.balance")}</dt><dd className="font-semibold">{lkr(e.totals.balance)}</dd>
        </dl>
        <ul className="divide-y">
          {e.payments.map((p) => (
            <li key={p.id} className="flex flex-col gap-1 py-2">
              <p>{p.label} · {t("events.due", { date: formatDate(p.dueDate, locale) })} · <strong>{lkr(p.amountCents)}</strong></p>
              {p.paidDate ? (
                <p className="text-sm">{t("receipt.paid")} {formatDate(p.paidDate, locale)}</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {(["CASH", "CARD", "BANK"] as const).map((m) => (
                    <ActionButton key={m} confirm={t("deposit.confirmReceived")} action={paidAction.bind(null, e.id, p.id, m)}>{t(`receipt.${m.toLowerCase()}`)}</ActionButton>
                  ))}
                  <ActionButton variant="ghost" confirm={t("common.confirmRemove")} action={removeStageAction.bind(null, e.id, p.id)}>{t("common.remove")}</ActionButton>
                </div>
              )}
            </li>
          ))}
        </ul>
        {open && e.payments.length === 0 && e.totals.total > 0 && <ActionButton action={suggestAction.bind(null, e.id)}>{t("events.suggest")}</ActionButton>}
        {open && (
          <Disclosure summary={t("events.addStage")}>
            <ActionForm action={stageAction.bind(null, e.id)} submit={t("common.add")} resetOnSuccess>
              <Field label={t("events.stageName")} name="label" required maxLength={60} />
              <Field label={t("events.dueDate")} name="dueDate" type="date" required />
              <Field label={t("bill.amount")} name="amount" inputMode="decimal" required />
            </ActionForm>
          </Disclosure>
        )}
      </Section>

      {open && (
        <Section title={t("events.details")}>
          <ActionForm action={detailsAction.bind(null, e.id)} submit={t("common.save")}>
            <Field label={t("booking.date")} name="date" type="date" defaultValue={iso(e.date)} required />
            <Field label={t("events.venue")} name="venue" defaultValue={e.venue} maxLength={200} />
            <Field label={t("events.travelCharge")} name="travel" inputMode="decimal" defaultValue={toRupeeInput(e.travelCents)} />
            <Field label={t("events.travelMin")} name="travelMin" type="number" min={0} max={300} defaultValue={e.travelMin} />
            <Field label={t("events.discount")} name="discount" inputMode="decimal" defaultValue={toRupeeInput(e.discountCents)} />
            <TextArea label={t("events.terms")} name="terms" defaultValue={e.terms} maxLength={3000} />
            <TextArea label={t("events.notes")} name="notes" defaultValue={e.notes} maxLength={2000} />
          </ActionForm>
        </Section>
      )}
    </div>
  );
}
