import { ReceiptText } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { requireWorkspace } from "@/domain/session";
import { EmptyState } from "@/ui/empty-state";

export default async function BillPage() {
  await requireWorkspace("bill.create");
  const t = await getTranslations();
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">{t("nav.bill")}</h1>
      <EmptyState
        icon={ReceiptText}
        title={t("bill.emptyTitle")}
        body={t("placeholder.body")}
        action={{ href: "/today", label: t("placeholder.action") }}
      />
    </div>
  );
}
