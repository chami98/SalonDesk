import { getTranslations } from "next-intl/server";
import { planAction } from "@/app/_actions/admin";
import { FEATURES } from "@/domain/entitlements";
import { formatLkr, toRupeeInput } from "@/domain/money";
import { requireAdmin } from "@/domain/session";
import { loadAdmin } from "@/ui/admin/data";
import { PageHead } from "@/ui/admin/parts";
import { cardClass } from "@/ui/card";
import { CheckField, Field } from "@/ui/fields";
import { ActionForm } from "@/ui/form";

export default async function AdminPlans() {
  await requireAdmin();
  const t = await getTranslations();
  const { plans, salons } = await loadAdmin();
  return (
    <>
      <PageHead title={t("admin.plans")} hint={t("admin.plansHint")} />
      <ul className="grid gap-3 lg:grid-cols-3">
        {plans.map((p) => (
          <li key={p.id} className={`${cardClass} flex flex-col gap-3 p-4`}>
            <div>
              <h2 className="text-lg font-semibold">{p.name}</h2>
              <p className="text-2xl font-semibold tabular-nums">{formatLkr(p.priceCents)} <span className="text-sm font-normal text-muted-foreground">{t("plan.perMonth")}</span></p>
              <p className="text-sm text-muted-foreground">{t("admin.paying", { n: salons.filter((s) => s.state === "active" && s.plan === p.id).length })}</p>
            </div>
            <ActionForm action={planAction.bind(null, p.id)} submit={t("common.save")}>
              <Field label={t("admin.price")} name="price" inputMode="decimal" required defaultValue={toRupeeInput(p.priceCents)} />
              <Field label={t("admin.branches")} name="maxBranches" type="number" min={1} required defaultValue={p.maxBranches} />
              <Field label={t("admin.staff")} name="maxStaff" type="number" min={1} required defaultValue={p.maxStaff} />
              <Field label={t("admin.sms")} name="smsCap" type="number" min={0} required defaultValue={p.smsCap} />
              {FEATURES.map((f) => <CheckField key={f} label={t(`plan.feature.${f}`)} name="features" value={f} defaultChecked={p.features.includes(f)} />)}
            </ActionForm>
          </li>
        ))}
      </ul>
    </>
  );
}
