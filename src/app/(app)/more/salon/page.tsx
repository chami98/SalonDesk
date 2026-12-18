import { getTranslations } from "next-intl/server";
import { requireWorkspace } from "@/domain/session";
import { PageTitle } from "@/ui/fields";
import { SalonPanel } from "@/ui/panels/salon";

export default async function Page() {
  const { ctx } = await requireWorkspace("salon.manage");
  const t = await getTranslations("more");
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{t("salon")}</PageTitle>
      <SalonPanel ctx={ctx} />
    </div>
  );
}
