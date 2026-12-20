import { CircleCheck } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { requireAdmin } from "@/domain/session";
import { loadAdmin } from "@/ui/admin/data";
import { PageHead } from "@/ui/admin/parts";
import { TicketItem } from "@/ui/admin/work";
import { EmptyState } from "@/ui/empty-state";

export default async function AdminSupport() {
  await requireAdmin();
  const t = await getTranslations();
  const { tickets } = await loadAdmin();
  // Waiting for a reply first; within each, the oldest first.
  const ordered = [...tickets].sort((a, b) => Number(Boolean(a.reply)) - Number(Boolean(b.reply)));
  return (
    <>
      <PageHead title={t("support.title")} hint={t("admin.openCount", { n: tickets.length })} />
      {ordered.length === 0 ? (
        <EmptyState icon={CircleCheck} title={t("support.noneOpen")} body={t("admin.noTicketsBody")} />
      ) : (
        <ul className="flex flex-col gap-3">{ordered.map((k) => <TicketItem key={k.id} ticket={k} />)}</ul>
      )}
    </>
  );
}
