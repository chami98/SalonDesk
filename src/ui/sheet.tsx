"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { Button } from "./button";

/**
 * A bottom sheet on phones, a drawer from the right on larger screens. Native dialog: focus is trapped and Escape closes.
 * Tapping the dimmed page closes it too, unless something has been entered (`keep`, or anything typed).
 */
export function Sheet({ title, onClose, keep, children }: { title: string; onClose: () => void; keep?: boolean; children: React.ReactNode }) {
  const t = useTranslations("common");
  const ref = useRef<HTMLDialogElement>(null);
  const typed = useRef(false);
  const pressedOutside = useRef(false);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  /** The backdrop reports the dialog itself as the target, at a point outside its box. */
  function outside(e: React.MouseEvent) {
    const box = ref.current!.getBoundingClientRect();
    return e.target === ref.current && (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom);
  }

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onChange={() => (typed.current = true)}
      onPointerDown={(e) => (pressedOutside.current = outside(e))}
      // Both ends outside, so a text selection dragged off the panel does not close it.
      onClick={(e) => pressedOutside.current && outside(e) && !keep && !typed.current && onClose()}
      aria-label={title}
      className="sheet mx-auto mt-auto mb-0 max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-xl border bg-card p-4 text-foreground shadow-overlay backdrop:bg-black/40 md:mt-0 md:mr-0 md:h-dvh md:max-h-dvh md:max-w-md md:rounded-t-none md:rounded-l-xl md:p-6"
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

/** The total and main action, staying in view while the sheet scrolls. Put it last. */
export function SheetFooter({ children }: { children: React.ReactNode }) {
  return <div className="sticky -bottom-4 z-10 -mx-4 -mb-4 flex flex-col gap-2 border-t bg-card p-4 md:-bottom-6 md:-mx-6 md:-mb-6 md:px-6">{children}</div>;
}
