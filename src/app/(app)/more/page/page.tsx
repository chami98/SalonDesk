import { getTranslations } from "next-intl/server";
import { db } from "@/db";
import { loadSalon } from "@/domain/public";
import { requireWorkspace } from "@/domain/session";
import { PageTitle } from "@/ui/fields";
import { PageEditor } from "./editor";

export default async function Page() {
  const { ctx } = await requireWorkspace("salon.manage");
  const t = await getTranslations("more");
  const salon = await db.forContext(ctx, (tx) => loadSalon(tx, ctx.tenantId));
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{t("publicPage")}</PageTitle>
      <PageEditor initial={salon} />
    </div>
  );
}
