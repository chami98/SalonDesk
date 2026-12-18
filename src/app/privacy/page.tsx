import { getTranslations } from "next-intl/server";
import { brand } from "@/config/brand";

export default async function PrivacyPage() {
  const t = await getTranslations("privacy");
  return (
    <main className="mx-auto flex max-w-prose flex-col gap-3 p-6">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <p>{t("who", { brand: brand.name })}</p>
      <p>{t("what")}</p>
      <p>{t("marketing")}</p>
      <p>{t("rights")}</p>
    </main>
  );
}
