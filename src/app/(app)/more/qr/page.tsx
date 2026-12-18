import { getTranslations } from "next-intl/server";
import { requireWorkspace } from "@/domain/session";
import { PageTitle } from "@/ui/fields";
import { QrPanel } from "@/ui/panels/qr";

export default async function Page() {
  const { ctx } = await requireWorkspace("branch.manage");
  const t = await getTranslations("more");
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{t("qr")}</PageTitle>
      <QrPanel ctx={ctx} />
    </div>
  );
}
