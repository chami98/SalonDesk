import { useTranslations } from "next-intl";

export default function Loading() {
  const t = useTranslations("common");
  return (
    <div role="status" className="flex flex-col gap-3">
      <span className="sr-only">{t("loading")}</span>
      <div className="h-8 w-40 animate-pulse rounded-md bg-secondary" />
      <div className="h-40 animate-pulse rounded-xl bg-secondary" />
    </div>
  );
}
