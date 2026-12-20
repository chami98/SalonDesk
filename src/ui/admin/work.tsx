import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { answerAction, decideAction } from "@/app/_actions/admin";
import type { adminOverview } from "@/domain/admin";
import { formatLkr } from "@/domain/money";
import { formatDate } from "@/lib/format";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { cardClass } from "@/ui/card";
import { cn } from "@/lib/utils";
import { CheckField, TextArea } from "@/ui/fields";
import { ActionButton, ActionForm } from "@/ui/form";

type Overview = Awaited<ReturnType<typeof adminOverview>>;

export function PaymentItem({ payment: p, plan }: { payment: Overview["payments"][number]; plan: string }) {
  const t = useTranslations("admin");
  return (
    <li className={cn(cardClass, "flex flex-col gap-3 p-4")}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <Link href={`/admin/salons/${p.tenant_id}`} className="inline-flex min-h-12 items-center font-semibold break-words underline underline-offset-4">{p.salon}</Link>
          <p className="text-sm text-muted-foreground">{t("payFor", { plan, months: p.months })} · {formatDate(p.created_at)}</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <p className="text-2xl font-semibold tabular-nums">{formatLkr(p.amount)}</p>
          <Badge>{t(p.method === "slip" ? "method.slip" : "method.online")}</Badge>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t pt-3">
        {p.method === "slip" && (
          <Button asChild variant="outline">
            <a href={`/api/admin/slip/${p.tenant_id}/${p.id}`} target="_blank" rel="noreferrer"><ExternalLink aria-hidden />{t("viewSlip")}</a>
          </Button>
        )}
        <span className="ml-auto flex flex-wrap justify-end gap-2">
          <ActionButton confirm={t("confirmReject")} action={decideAction.bind(null, p.tenant_id, p.id, false)}>{t("reject")}</ActionButton>
          <ActionButton variant="default" confirm={t("confirmApprove")} action={decideAction.bind(null, p.tenant_id, p.id, true)}>{t("approve")}</ActionButton>
        </span>
      </div>
    </li>
  );
}

export function TicketItem({ ticket: k }: { ticket: Overview["tickets"][number] }) {
  const t = useTranslations();
  return (
    <li className={cn(cardClass, "flex flex-col gap-3 p-4")}>
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2 className="text-lg font-semibold break-words">{k.subject}</h2>
          <Badge tone={k.reply ? "success" : "warning"}>{t(k.reply ? "admin.replied" : "admin.needsReply")}</Badge>
        </div>
        <Link href={`/admin/salons/${k.tenant_id}`} className="inline-flex min-h-12 items-center text-sm underline underline-offset-4">{k.salon}</Link>
        <span className="text-sm text-muted-foreground"> · {formatDate(k.created_at)}</span>
        <p className="whitespace-pre-line break-words">{k.body}</p>
      </div>
      <ActionForm action={answerAction.bind(null, k.tenant_id, k.id)} submit={t("common.save")}>
        <TextArea label={t("support.reply")} name="reply" maxLength={2000} defaultValue={k.reply ?? ""} />
        <CheckField label={t("support.close")} name="close" />
      </ActionForm>
    </li>
  );
}
