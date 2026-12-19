import { getLocale, getTranslations } from "next-intl/server";
import { deletionAction, testPayAction } from "@/app/_actions/account";
import { formatLkr } from "@/domain/money";
import { requireWorkspace } from "@/domain/session";
import { overview, platformCheckout } from "@/domain/subscriptions";
import { colomboDate } from "@/lib/time";
import { onlinePaymentAvailable } from "@/providers/payment";
import { Button } from "@/ui/button";
import { Badge, Field, PageTitle, Section } from "@/ui/fields";
import { ActionButton, ActionForm } from "@/ui/form";
import { PayHereForm } from "@/ui/payhere-form";
import { PayForm } from "./slip-form";
import { formatDate } from "@/lib/format";

export default async function SubscriptionPage({ searchParams }: { searchParams: Promise<{ pay?: string }> }) {
  const workspace = await requireWorkspace("salon.manage");
  const t = await getTranslations();
  const locale = await getLocale();
  const data = await overview(workspace);
  const { pay } = await searchParams;
  const paying = data.payments.find((p) => p.id === pay && p.status === "PENDING" && p.method === "online");
  const { current } = data;
  const form = paying ? await platformCheckout(workspace, paying, workspace.user.name) : null;

  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{t("more.subscription")}</PageTitle>
      {paying && (
        <Section title={form ? t("plan.pay") : t("plan.testPayment")}>
          <p>{paying.planId} × {paying.months} · {formatLkr(paying.amountCents)}</p>
          {form ? <PayHereForm form={form} label={t("plan.payNow")} /> : <ActionButton variant="default" action={testPayAction.bind(null, paying.id)}>{t("plan.payNow")}</ActionButton>}
        </Section>
      )}
      <p role="status" className="rounded-xl border bg-card shadow-card p-4">
        {t(`plan.state.${current.state}`, { date: current.until, plan: data.plans.find((p) => p.id === current.planId)?.name ?? current.planId })}
      </p>
      <Section title={t("plan.plans")}>
        <ul className="divide-y">
          {data.plans.map((p) => (
            <li key={p.id} className="py-2">
              <p className="font-medium">{p.name} · {formatLkr(p.priceCents)} {t("plan.perMonth")}</p>
              <p className="text-sm text-muted-foreground">
                {t("plan.limits", { branches: p.maxBranches, staff: p.maxStaff, sms: p.smsCap })}
                {p.features.map((f) => ` · ${t(`plan.feature.${f}`)}`).join("")}
              </p>
            </li>
          ))}
        </ul>
      </Section>
      <Section title={t("plan.pay")}>
        <PayForm
          plans={data.plans.map((p) => ({ id: p.id, name: p.name, price: formatLkr(p.priceCents) }))}
          online={onlinePaymentAvailable()}
          bank={process.env.PLATFORM_BANK_DETAILS ?? "—"}
        />
      </Section>
      {data.payments.length > 0 && (
        <Section title={t("plan.history")}>
          <ul className="divide-y">
            {data.payments.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 py-2">
                <span>{formatDate(p.createdAt, locale)} · {p.planId} × {p.months} · {formatLkr(p.amountCents)}</span>
                <Badge>{t(`plan.status.${p.status}`)}</Badge>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section title={t("privacy.yourData")}>
        <Button asChild variant="outline"><a href="/api/export" download>{t("privacy.exportAll")}</a></Button>
        {data.deleteRequestedAt ? (
          <>
            <p role="status">{t("privacy.deleteRequested", { date: colomboDate(data.deleteRequestedAt) })}</p>
            <ActionForm action={deletionAction.bind(null, false)} submit={t("privacy.keep")}>{null}</ActionForm>
          </>
        ) : (
          <ActionForm action={deletionAction.bind(null, true)} submit={t("privacy.askDelete")}>
            <Field label={t("privacy.typeName")} name="name" required autoComplete="off" />
          </ActionForm>
        )}
      </Section>
    </div>
  );
}
