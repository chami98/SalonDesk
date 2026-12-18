import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { answerAction, decideAction, deleteSalonAction, planAction } from "@/app/_actions/admin";
import { adminOverview } from "@/domain/admin";
import { FEATURES } from "@/domain/entitlements";
import { formatLkr, toRupeeInput } from "@/domain/money";
import { requireAdmin } from "@/domain/session";
import { colomboDate } from "@/lib/time";
import { CheckField, Disclosure, Field, Section, TextArea } from "@/ui/fields";
import { ActionButton, ActionForm } from "@/ui/form";

export const metadata = { robots: { index: false } };

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireAdmin();
  const t = await getTranslations();
  const { salons, payments, plans, history, tickets } = await adminOverview();
  const q = ((await searchParams).q ?? "").trim().toLowerCase();
  const found = salons.filter((s) => !q || `${s.name} ${s.slug} ${s.owner_phone ?? ""}`.toLowerCase().includes(q));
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
      <Section title={`${t("support.title")} (${tickets.length})`}>
        {tickets.length === 0 && <p>{t("support.noneOpen")}</p>}
        <ul className="divide-y">
          {tickets.map((k) => (
            <li key={k.id} className="flex flex-col gap-2 py-3">
              <p><strong>{k.salon}</strong> · {k.subject} · {colomboDate(k.created_at)}</p>
              <p className="whitespace-pre-line">{k.body}</p>
              <ActionForm action={answerAction.bind(null, k.tenant_id, k.id)} submit={t("common.save")}>
                <TextArea label={t("support.reply")} name="reply" maxLength={2000} defaultValue={k.reply ?? ""} />
                <CheckField label={t("support.close")} name="close" />
              </ActionForm>
            </li>
          ))}
        </ul>
      </Section>
      <Section title={`${t("admin.salons")} (${salons.length})`}>
        <form className="flex items-end gap-2">
          <div className="flex-1"><Field label={t("admin.search")} name="q" defaultValue={q} /></div>
          <button className="h-12 rounded-md border px-4">{t("cash.show")}</button>
        </form>
        <ul className="divide-y">
          {found.slice(0, 50).map((s) => (
            <li key={s.id} className="flex flex-col gap-1 py-2">
              <p className="font-medium"><Link className="underline" href={`/admin/salons/${s.id}`}>{s.name}</Link> <span className="text-muted-foreground">/{s.slug}</span></p>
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
      <Section title={t("admin.history")}>
        <ul className="divide-y">
          {history.map((p) => (
            <li key={p.id} className="py-2 text-sm">
              {p.salon} · {p.plan} × {p.months} · {formatLkr(p.amount)} · {p.method} · {p.status === "APPROVED" ? t("admin.approved") : t("admin.rejected")} · {p.decided_at ? colomboDate(p.decided_at) : "—"}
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
