import { getTranslations } from "next-intl/server";
import { requireWorkspace } from "@/domain/session";
import { PageTitle } from "@/ui/fields";
import { ServicesPanel } from "@/ui/panels/services";

export default async function Page() {
  const { ctx } = await requireWorkspace("catalog.manage");
  const t = await getTranslations("more");
  return (
    <div data-wide className="flex flex-col gap-4">
      <PageTitle>{t("services")}</PageTitle>
      <ServicesPanel ctx={ctx} />
    </div>
  );
}
