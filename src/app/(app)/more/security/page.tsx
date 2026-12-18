import { getTranslations } from "next-intl/server";
import { requireWorkspace } from "@/domain/session";
import { TotpSettings } from "./totp";

export default async function SecurityPage() {
  const { user } = await requireWorkspace();
  const t = await getTranslations("more");
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">{t("security")}</h1>
      <TotpSettings enabled={Boolean(user.totpEnabled)} />
    </div>
  );
}
