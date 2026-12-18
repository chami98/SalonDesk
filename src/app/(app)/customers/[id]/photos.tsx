"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { photoAction } from "@/app/_actions/profile";
import { resizeImage } from "@/lib/resize-image";
import { SelectField } from "@/ui/fields";

export function PhotoUpload({ customerId }: { customerId: string }) {
  const t = useTranslations();
  const router = useRouter();
  const [kind, setKind] = useState("before");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-2">
      <SelectField label={t("profile.kind")} name="kind" value={kind} onChange={(e) => setKind(e.target.value)}
        options={[{ value: "before", label: t("profile.before") }, { value: "after", label: t("profile.after") }]} />
      <label htmlFor="customer-photo" className="text-sm font-medium">{t("profile.addPhoto")}</label>
      <input
        id="customer-photo"
        type="file"
        accept="image/*"
        disabled={pending}
        className="min-h-12 rounded-md border p-2 text-sm"
        onChange={(e) => {
          const input = e.target;
          const file = input.files?.[0];
          if (!file) return;
          start(async () => {
            setError("");
            try {
              const form = new FormData();
              form.set("kind", kind);
              form.set("file", new File([await resizeImage(file, 1200)], "photo.jpg", { type: "image/jpeg" }));
              const r = await photoAction(customerId, form);
              if (r.error) setError(t(`errors.${r.error}`));
              else {
                input.value = "";
                router.refresh();
              }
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
