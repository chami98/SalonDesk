"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/ui/button";

export function PrintButton() {
  const t = useTranslations("qr");
  return <Button className="print:hidden" onClick={() => window.print()}>{t("print")}</Button>;
}
