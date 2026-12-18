import { getTranslations } from "next-intl/server";
import { advanceAction, payAction, ratesAction, removeRuleAction, ruleAction } from "@/app/_actions/money";
import { formatLkr, toRupeeInput } from "@/domain/money";
import { payRules } from "@/domain/money-book";
import { requireWorkspace } from "@/domain/session";
import { colomboDate } from "@/lib/time";
import { CheckField, Disclosure, Field, PageTitle, Section, SelectField } from "@/ui/fields";
import { ActionButton, ActionForm } from "@/ui/form";

export default async function PayRulesPage() {
  const workspace = await requireWorkspace("money.manage");
  const t = await getTranslations();
  const d = await payRules(workspace);
  const staff = d.staff.map((s) => ({ value: s.id, label: s.name }));
  const itemName = (kind: string, id: string | null) =>
    id ? (d.services.find((s) => s.id === id)?.nameEn ?? d.products.find((p) => p.id === id)?.name ?? "?") : t(`money.all.${kind}`);
  const percent = (bp: number) => `${bp / 100}%`;

  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{t("money.rules")}</PageTitle>

      <Section title={t("money.commission")}>
        <p className="text-sm text-muted-foreground">{t("money.ruleHelp")}</p>
        <ul className="divide-y">
          {d.rules.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-2 py-1">
              <span>
                {d.staff.find((s) => s.id === r.staffId)?.name ?? t("money.everyone")} · {itemName(r.kind, r.refId)} · {percent(r.basisPoints)}
                {r.fromCents !== null && ` · ${t("money.fromSales", { amount: formatLkr(r.fromCents) })}`}
              </span>
              <ActionButton variant="ghost" confirm={t("common.confirmRemove")} action={removeRuleAction.bind(null, r.id)}>{t("common.remove")}</ActionButton>
            </li>
          ))}
        </ul>
        <ActionForm action={ruleAction} submit={t("common.add")} resetOnSuccess>
          <SelectField label={t("money.who")} name="staffId" options={[{ value: "", label: t("money.everyone") }, ...staff]} />
          <SelectField label={t("money.item")} name="item" options={[
            { value: "service", label: t("money.all.service") },
            { value: "product", label: t("money.all.product") },
            ...d.services.map((s) => ({ value: `service:${s.id}`, label: s.nameEn })),
            ...d.products.map((p) => ({ value: `product:${p.id}`, label: p.name })),
          ]} />
          <Field label={t("billing.percent")} name="percent" type="number" min={0} max={100} step="0.01" required />
          <Field label={t("money.tierFrom")} name="from" inputMode="decimal" hint={t("money.tierHint")} />
        </ActionForm>
      </Section>

      <Section title={t("money.salary")}>
        {d.staff.map((s) => {
          const p = d.pay.find((x) => x.staffId === s.id);
          return (
            <Disclosure key={s.id} summary={`${s.name}${p ? ` · ${formatLkr(p.basicCents)}` : ""}`}>
              <ActionForm action={payAction.bind(null, s.id)} submit={t("common.save")}>
                <Field label={t("money.basic")} name="basic" inputMode="decimal" defaultValue={toRupeeInput(p?.basicCents ?? 0n)} />
                <Field label={t("money.allowance")} name="allowance" inputMode="decimal" defaultValue={toRupeeInput(p?.allowanceCents ?? 0n)} />
                <CheckField label={t("money.epfApplies")} name="epf" defaultChecked={p?.epf ?? true} />
              </ActionForm>
            </Disclosure>
          );
        })}
      </Section>

      <Section title={t("money.advances")}>
        <ActionForm action={advanceAction} submit={t("common.add")} resetOnSuccess>
          <SelectField label={t("money.who")} name="staffId" options={staff} />
          <Field label={t("booking.date")} name="date" type="date" defaultValue={colomboDate()} required />
          <Field label={t("bill.amount")} name="amount" inputMode="decimal" required />
          <Field label={t("staff.note")} name="note" maxLength={100} />
        </ActionForm>
      </Section>

      <Section title={t("money.epfTitle")}>
        <p className="text-sm text-muted-foreground">{t("money.confirmRates")}</p>
        <ActionForm action={ratesAction} submit={t("common.save")}>
          <Field label={t("money.epfEmployee")} name="epfEmployee" type="number" step="0.01" min={0} max={100} defaultValue={d.rates.epfEmployeeBp / 100} required />
          <Field label={t("money.epfEmployer")} name="epfEmployer" type="number" step="0.01" min={0} max={100} defaultValue={d.rates.epfEmployerBp / 100} required />
          <Field label={t("money.etf")} name="etf" type="number" step="0.01" min={0} max={100} defaultValue={d.rates.etfEmployerBp / 100} required />
          <CheckField label={t("money.onCommission")} name="onCommission" defaultChecked={d.rates.epfOnCommission} />
        </ActionForm>
      </Section>
    </div>
  );
}
