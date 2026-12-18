import { getTranslations } from "next-intl/server";
import { decideAction, deleteSalonAction, planAction } from "@/app/_actions/admin";
import { adminOverview } from "@/domain/admin";
import { FEATURES } from "@/domain/entitlements";
import { formatLkr, toRupeeInput } from "@/domain/money";
import { requireAdmin } from "@/domain/session";
import { colomboDate } from "@/lib/time";
import { CheckField, Disclosure, Field, Section } from "@/ui/fields";
import { ActionButton, ActionForm } from "@/ui/form";

export const metadata = { robots: { index: false } };

export default async function AdminPage() {
  await requireAdmin();
  const t = await getTranslations();
  const { salons, payments, plans } = await adminOverview();
  const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "—");
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 p-4">
      <h1 className="text-2xl font-semibold">{t("admin.title")}</h1>
      <Section title={t("admin.payments")}>
        {payments.length === 0 && <p>{t("admin.noPayments")}</p>}
        <ul className="divide-y">
          {payments.map((p) => (
            <li key={p.id} className="flex flex-col gap-2 py-3">
              <p><strong>{p.salon}</strong> · {p.plan} × {p.months} · {formatLkr(p.amount)} · {p.method} · {colomboDate(p.created_at)}</p>
              {p.method === "slip" && <a className="underline" href={`/api/admin/slip/${p.tenant_id}/${p.id}`} target="_blank" rel="noreferrer">{t("admin.viewSlip")}</a>}
              <div className="flex gap-2">
                <ActionButton variant="default" confirm={t("admin.confirmApprove")} action={decideAction.bind(null, p.tenant_id, p.id, true)}>{t("admin.approve")}</ActionButton>
                <ActionButton confirm={t("admin.confirmReject")} action={decideAction.bind(null, p.tenant_id, p.id, false)}>{t("admin.reject")}</ActionButton>
              </div>
            </li>
          ))}
        </ul>
      </Section>
      <Section title={`${t("admin.salons")} (${salons.length})`}>
        <ul className="divide-y">
          {salons.map((s) => (
            <li key={s.id} className="flex flex-col gap-1 py-2">
              <p className="font-medium">{s.name} <span className="text-muted-foreground">/{s.slug}</span></p>
              <p className="text-sm">{s.plan ?? "trial"} · {t("admin.since")} {colomboDate(s.created_at)} · {t("admin.paidUntil")} {day(s.paid_until)}</p>
              {s.delete_requested && (
                <ActionButton variant="destructive" confirm={t("admin.confirmDelete")} action={deleteSalonAction.bind(null, s.id)}>
                  {t("admin.delete", { date: colomboDate(s.delete_requested) })}
                </ActionButton>
              )}
            </li>
          ))}
        </ul>
      </Section>
      <Section title={t("admin.plans")}>
        {plans.map((p) => (
          <Disclosure key={p.id} summary={`${p.name} · ${formatLkr(p.priceCents)}`}>
            <ActionForm action={planAction.bind(null, p.id)} submit={t("common.save")}>
              <Field label={t("admin.price")} name="price" inputMode="decimal" required defaultValue={toRupeeInput(p.priceCents)} />
              <Field label={t("admin.branches")} name="maxBranches" type="number" min={1} required defaultValue={p.maxBranches} />
              <Field label={t("admin.staff")} name="maxStaff" type="number" min={1} required defaultValue={p.maxStaff} />
              <Field label={t("admin.sms")} name="smsCap" type="number" min={0} required defaultValue={p.smsCap} />
              {FEATURES.map((f) => <CheckField key={f} label={t(`plan.feature.${f}`)} name="features" value={f} defaultChecked={p.features.includes(f)} />)}
            </ActionForm>
          </Disclosure>
        ))}
      </Section>
    </main>
  );
}
