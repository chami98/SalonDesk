import { History } from "lucide-react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { auditTrail } from "@/domain/reports";
import { requireWorkspace } from "@/domain/session";
import { timeLabel } from "@/lib/time";
import { Button } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { PageTitle } from "@/ui/fields";
import { formatDate } from "@/lib/format";

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const workspace = await requireWorkspace("audit.view");
  const t = await getTranslations();
  const locale = await getLocale();
  const page = Math.max(0, Math.trunc(Number((await searchParams).page)) || 0);
  const { rows, more } = await auditTrail(workspace, page);
  return (
    <div className="flex flex-col gap-3">
      <PageTitle>{t("more.audit")}</PageTitle>
      {rows.length === 0 && <EmptyState icon={History} title={t("audit.empty")} body={t("audit.emptyBody")} />}
      <ul className="divide-y rounded-xl border bg-card shadow-card empty:hidden">
        {rows.map((r) => {
          const key = `audit.action.${r.action.replace(/\./g, "_")}`;
          return (
            <li key={r.id} className="flex flex-col px-3 py-2">
              <span className="font-medium">{t.has(key) ? t(key) : r.action}</span>
              <span className="text-sm text-muted-foreground">{r.who} · {formatDate(r.createdAt, locale)} {timeLabel(r.createdAt)}</span>
              {r.data !== null && (
                <span className="text-sm break-words text-muted-foreground">
                  {Object.entries(r.data as Record<string, unknown>).map(([k, v]) => `${k}: ${String(v)}`).join(" · ")}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <div className="flex justify-between">
        {page > 0 ? <Button asChild variant="outline"><Link href={`/more/audit?page=${page - 1}`}>{t("audit.newer")}</Link></Button> : <span />}
        {more && <Button asChild variant="outline"><Link href={`/more/audit?page=${page + 1}`}>{t("audit.older")}</Link></Button>}
      </div>
    </div>
  );
}
