import { SearchX } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/ui/empty-state";

export default async function NotFound() {
  const t = await getTranslations("common");
  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <EmptyState icon={SearchX} title={t("notFoundTitle")} body={t("notFoundBody")} action={{ href: "/today", label: t("goToday") }} />
    </main>
  );
}
