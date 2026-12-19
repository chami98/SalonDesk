import { Wallet } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { depositAction } from "@/app/_actions/deposits";
import { listDeposits } from "@/domain/deposits";
import { formatLkr } from "@/domain/money";
import { can } from "@/domain/permissions";
import { requireWorkspace } from "@/domain/session";
import { timeLabel } from "@/lib/time";
import { EmptyState } from "@/ui/empty-state";
import { Badge, PageTitle } from "@/ui/fields";
import { ActionButton } from "@/ui/form";
import { formatDate } from "@/lib/format";

export default async function DepositsPage() {
  const workspace = await requireWorkspace("booking.manage");
  const t = await getTranslations();
  const locale = await getLocale();
  const rows = await listDeposits(workspace);
  return (
    <div className="flex flex-col gap-3">
      <PageTitle>{t("more.deposits")}</PageTitle>
      {rows.length === 0 && <EmptyState icon={Wallet} title={t("deposit.none")} body={t("deposit.noneBody")} />}
      <ul className="divide-y rounded-xl border bg-card shadow-card empty:hidden">
        {rows.map((d) => (
          <li key={d.id} className="flex flex-col gap-2 p-3">
            <p className="flex justify-between gap-2">
              <span className="font-medium">{d.customer}</span>
              <strong>{formatLkr(d.amountCents)}</strong>
            </p>
            <p className="text-sm text-muted-foreground">
              {formatDate(d.startsAt, locale)} {timeLabel(d.startsAt)} · {t(`status.${d.bookingStatus}`)} <Badge>{t(`deposit.status.${d.status}`)}</Badge>
            </p>
            {d.slipMime && <a className="flex min-h-12 items-center underline" href={`/api/deposits/${d.id}`} target="_blank" rel="noreferrer">{t("admin.viewSlip")}</a>}
            <div className="flex flex-wrap gap-2">
              {d.status !== "PAID" && (
                <ActionButton variant="default" confirm={t("deposit.confirmReceived")} action={depositAction.bind(null, d.id, "received")}>{t("deposit.received")}</ActionButton>
              )}
              {d.status === "SUBMITTED" && (
                <ActionButton confirm={t("admin.confirmReject")} action={depositAction.bind(null, d.id, "reject")}>{t("admin.reject")}</ActionButton>
              )}
              {d.status === "PAID" && can(workspace.role, "bill.void") && (
                <ActionButton confirm={t("deposit.confirmRefund")} action={depositAction.bind(null, d.id, "refund")}>{t("deposit.refunded")}</ActionButton>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
