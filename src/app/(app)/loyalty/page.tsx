import { getLocale, getTranslations } from "next-intl/server";
import { hidePlanAction, loyaltySettingsAction, planAction, voidSaleAction, voucherAction } from "@/app/_actions/loyalty";
import { loyaltyPage } from "@/domain/loyalty";
import { formatLkr, toRupeeInput } from "@/domain/money";
import { can } from "@/domain/permissions";
import { requireWorkspace } from "@/domain/session";
import { Disclosure, Field, PageTitle, Section, SelectField } from "@/ui/fields";
import { ActionButton, ActionForm } from "@/ui/form";
import { formatDate } from "@/lib/format";

export default async function LoyaltyPage() {
  const workspace = await requireWorkspace("bill.create");
  const t = await getTranslations();
  const locale = await getLocale();
  const d = await loyaltyPage(workspace);
  const branches = d.branches.map((b) => ({ value: b.id, label: b.name }));
  const methods = (["CASH", "CARD", "BANK", "QR"] as const).map((m) => ({ value: m, label: m === "QR" ? "LankaQR" : t(`receipt.${m.toLowerCase()}`) }));

  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{t("more.loyalty")}</PageTitle>

      <Section title={t("loyalty.sellVoucher")}>
        <ActionForm action={voucherAction} submit={t("loyalty.sell")} resetOnSuccess>
          <SelectField label={t("week.branch")} name="branchId" options={branches} />
          <Field label={t("bill.amount")} name="amount" inputMode="decimal" required />
          <SelectField label={t("bill.method")} name="method" options={methods} />
          <Field label={t("loyalty.forName")} name="forName" maxLength={80} />
          <Field label={t("loyalty.validDays")} name="validDays" type="number" min={1} max={3650} defaultValue={180} required />
        </ActionForm>
        <ul className="divide-y">
          {d.vouchers.map((v) => (
            <li key={v.id} className="flex flex-wrap justify-between gap-2 py-2">
              <span><strong className="font-mono">{v.code}</strong>{v.forName && ` · ${v.forName}`}</span>
              <span>{t("loyalty.remaining", { amount: formatLkr(v.balanceCents), date: formatDate(v.expiresOn, locale) })}</span>
            </li>
          ))}
        </ul>
      </Section>

      {d.sales.length > 0 && (
        <Section title={t("loyalty.soldToday")}>
          <ul className="divide-y">
            {d.sales.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2 py-1">
                <span>{s.label} · {formatLkr(s.amountCents)}</span>
                {can(workspace.role, "bill.void") && (
                  <ActionButton variant="ghost" confirm={t("common.confirmRemove")} action={voidSaleAction.bind(null, s.id)}>{t("loyalty.cancelSale")}</ActionButton>
                )}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {can(workspace.role, "catalog.manage") && (
        <Section title={t("loyalty.plans")}>
          <ul className="divide-y">
            {d.plans.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 py-1">
                <span>
                  {p.name} · {formatLkr(p.priceCents)} ·{" "}
                  {p.kind === "package" ? t("loyalty.left", { n: p.uses }) : t("loyalty.memberDiscount", { percent: p.discountBp / 100 })}
                </span>
                <ActionButton variant="ghost" confirm={t("common.confirmRemove")} action={hidePlanAction.bind(null, p.id)}>{t("common.remove")}</ActionButton>
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">{t("loyalty.sellFromCustomer")}</p>
          <Disclosure summary={t("loyalty.newPlan")}>
            <ActionForm action={planAction} submit={t("common.add")} resetOnSuccess>
              <Field label={t("special.name")} name="name" required maxLength={80} />
              <SelectField label={t("loyalty.type")} name="kind" options={[{ value: "package", label: t("loyalty.package") }, { value: "membership", label: t("loyalty.membership") }]} />
              <SelectField label={t("loyalty.packageService")} name="serviceId" options={[{ value: "", label: "—" }, ...d.services.map((s) => ({ value: s.id, label: s.nameEn }))]} />
              <Field label={t("loyalty.visits")} name="uses" type="number" min={0} />
              <Field label={t("loyalty.discountPercent")} name="discount" type="number" min={0} max={100} />
              <Field label={t("services.price")} name="price" inputMode="decimal" required />
              <Field label={t("loyalty.validDays")} name="validDays" type="number" min={1} max={3650} defaultValue={365} required />
            </ActionForm>
          </Disclosure>
        </Section>
      )}

      {can(workspace.role, "salon.manage") && (
        <Section title={t("loyalty.pointsTitle")}>
          <ActionForm action={loyaltySettingsAction} submit={t("common.save")}>
            <Field label={t("loyalty.per100")} name="pointsPer100" type="number" min={0} defaultValue={d.settings?.pointsPer100 ?? 0} hint={t("loyalty.offHint")} />
            <Field label={t("loyalty.pointValue")} name="pointValue" inputMode="decimal" defaultValue={toRupeeInput(BigInt(d.settings?.pointValueCents ?? 100))} />
            <Field label={t("loyalty.referralPoints")} name="referralPoints" type="number" min={0} defaultValue={d.settings?.referralPoints ?? 0} />
          </ActionForm>
        </Section>
      )}
    </div>
  );
}
