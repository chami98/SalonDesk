"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { Button } from "./button";

/** A bottom sheet on phones, a drawer from the right on larger screens. Native dialog: focus is trapped and Escape closes. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const t = useTranslations("common");
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-label={title}
      className="mx-auto mt-auto mb-0 max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border bg-card p-4 text-foreground shadow-overlay backdrop:bg-black/40 md:mt-0 md:mr-0 md:h-dvh md:max-h-dvh md:max-w-md md:rounded-t-none md:rounded-l-2xl md:p-6"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        <Button type="button" variant="ghost" size="icon" aria-label={t("close")} onClick={onClose}>
          <X aria-hidden />
        </Button>
      </div>
      <div className="flex flex-col gap-3">{children}</div>
    </dialog>
  );
}
