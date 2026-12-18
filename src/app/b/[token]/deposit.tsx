"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { slipUploadAction } from "@/app/_actions/deposits";
import { resizeImage } from "@/lib/resize-image";

/** The slip is shrunk on the phone before it is sent. */
export function SlipUpload({ token, hasQr }: { token: string; hasQr: boolean }) {
  const t = useTranslations();
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor="deposit-slip" className="text-sm font-medium">{t("deposit.sendSlip")}</label>
      <input
        id="deposit-slip"
        type="file"
        accept="image/*"
        disabled={pending}
        className="min-h-12 rounded-md border p-2 text-sm"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          start(async () => {
            try {
              const form = new FormData();
              form.set("file", new File([await resizeImage(file, 1600)], "slip.jpg", { type: "image/jpeg" }));
              const r = await slipUploadAction(token, hasQr ? "qr" : "bank", form);
              if (r.error) setError(t(`errors.${r.error}`));
              else router.refresh();
            } catch {
              setError(t("errors.invalid"));
            }
          });
        }}
      />
      {error && <p role="alert" className="text-destructive">{error}</p>}
    </div>
  );
}
