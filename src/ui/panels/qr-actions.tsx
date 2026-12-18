"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { markQrShared } from "@/app/_actions/setup";
import { Button } from "@/ui/button";

export function QrActions({ url, png, fileName, poster }: { url: string; png: string; fileName: string; poster: string }) {
  const t = useTranslations("qr");
  const [copied, setCopied] = useState(false);
  const used = () => void markQrShared();
  return (
    <div className="grid grid-cols-2 gap-2 print:hidden">
      <Button asChild variant="outline">
        <a href={png} download={fileName} onClick={used}>{t("download")}</a>
      </Button>
      <Button
        variant="outline"
        onClick={async () => {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          used();
        }}
      >
        {copied ? t("copied") : t("copy")}
      </Button>
      <Button asChild variant="outline">
        <a href={`https://wa.me/?text=${encodeURIComponent(url)}`} target="_blank" rel="noreferrer" onClick={used}>WhatsApp</a>
      </Button>
      <Button asChild variant="outline"><a href={poster} target="_blank" rel="noreferrer" onClick={used}>{t("poster")}</a></Button>
    </div>
  );
}
