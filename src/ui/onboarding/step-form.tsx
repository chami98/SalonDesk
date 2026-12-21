"use client";

import { useTranslations } from "next-intl";
import { unstable_rethrow, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { finishOnboarding, onboardingStep } from "@/app/_actions/onboarding";
import type { StepError } from "@/domain/first-run";
import { Button } from "@/ui/button";

/** The step's heading takes focus, so keyboard and screen reader users follow along. */
export function StepHeading({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return <h1 ref={ref} tabIndex={-1} className="text-3xl font-semibold text-balance outline-none">{children}</h1>;
}

/**
 * One step with its Back, Skip and Continue buttons. Submitting through onSubmit
 * keeps what was typed when the server says no, or cannot be reached.
 */
export function StepForm({ step, submit, back, skip, finish, children }: {
  step: string; submit: string; back?: boolean; skip?: boolean; finish?: boolean; children: React.ReactNode;
}) {
  const t = useTranslations("onboarding");
  const [error, setError] = useState<StepError | "network">();
  const [pending, start] = useTransition();
  const [finished, setFinished] = useState(false);
  const router = useRouter();

  const send = (work: () => Promise<{ error?: StepError }>, after?: () => void) =>
    start(async () => {
      setError(undefined);
      try {
        const result = await work();
        if (result?.error) setError(result.error);
        else after?.();
      } catch (e) {
        unstable_rethrow(e); // a redirect, not a failure
        setError("network");
      }
    });
  const busy = pending || finished;

  return (
    <form
      noValidate
      method="post"
      aria-busy={busy}
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (busy) return;
        const data = new FormData(e.currentTarget);
        if (finish) send(finishOnboarding, () => { setFinished(true); router.replace("/today"); });
        else send(() => onboardingStep(step, "save", data));
      }}
    >
      {children}
      {error && <p role="alert" className="rounded-lg border border-destructive bg-destructive/10 px-3 py-2">{t(`errors.${error}`)}</p>}
      <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:items-center">
        {back && (
          <Button type="button" variant="ghost" disabled={busy} onClick={() => send(() => onboardingStep(step, "back", new FormData()))}>
            {t("back")}
          </Button>
        )}
        <span className="hidden flex-1 sm:block" />
        {skip && (
          <Button type="button" variant="ghost" disabled={busy} onClick={() => send(() => onboardingStep(step, "skip", new FormData()))}>
            {t("skip")}
          </Button>
        )}
        <Button type="submit" size="lg" disabled={busy}>{busy ? t("saving") : submit}</Button>
      </div>
    </form>
  );
}
