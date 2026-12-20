import { CircleCheck } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { formatLkr } from "@/domain/money";
import { requireAdmin } from "@/domain/session";
import { formatDate } from "@/lib/format";
import { loadAdmin } from "@/ui/admin/data";
import { PageHead } from "@/ui/admin/parts";
import { PaymentItem } from "@/ui/admin/work";
import { Badge } from "@/ui/badge";
import { cardClass } from "@/ui/card";
import { EmptyState } from "@/ui/empty-state";

export default async function AdminPayments() {
  await requireAdmin();
  const t = await getTranslations("admin");
  const { payments, history, plans } = await loadAdmin();
  const planName = (id: string) => plans.find((p) => p.id === id)?.name ?? id;
  return (
    <>
      <PageHead title={t("paymentsNav")} />
      <section aria-labelledby="waiting" className="flex flex-col gap-2">
        <h2 id="waiting" className="text-lg font-semibold">{t("payments")}</h2>
        {payments.length === 0 ? (
          <EmptyState icon={CircleCheck} title={t("noPayments")} body={t("noPaymentsBody")} />
        ) : (
          <ul className="flex flex-col gap-2">{payments.map((p) => <PaymentItem key={p.id} payment={p} plan={planName(p.plan)} />)}</ul>
        )}
      </section>
      <section aria-labelledby="history" className="flex flex-col gap-2">
        <h2 id="history" className="text-lg font-semibold">{t("history")}</h2>
        {history.length === 0 ? <p className="text-muted-foreground">{t("noHistory")}</p> : (
          <ul className={`${cardClass} divide-y`}>
            {history.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-3">
                <div className="min-w-0">
                  <p className="font-medium break-words">{p.salon}</p>
                  <p className="text-sm text-muted-foreground">
                    {t("payFor", { plan: planName(p.plan), months: p.months })} · {t(p.method === "slip" ? "method.slip" : "method.online")} · {p.decided_at ? formatDate(p.decided_at) : "—"}
                  </p>
                </div>
                <div className="ml-auto flex items-center gap-3">
                  <Badge tone={p.status === "APPROVED" ? "success" : "danger"}>{p.status === "APPROVED" ? t("approved") : t("rejected")}</Badge>
                  <span className="font-semibold tabular-nums">{formatLkr(p.amount)}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
