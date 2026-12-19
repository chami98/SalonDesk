import { getTranslations } from "next-intl/server";
import { can } from "@/domain/permissions";
import { requireWorkspace } from "@/domain/session";
import { ThemePicker } from "./picker";

export default async function AppearancePage() {
  const { role } = await requireWorkspace();
  const t = await getTranslations("more");
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-semibold">{t("appearance")}</h1>
      <ThemePicker forSalon={can(role, "salon.manage")} />
    </div>
  );
}
