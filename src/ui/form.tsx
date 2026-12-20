"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import type { State } from "@/app/_actions/run";
import { Button } from "./button";
import { Toast } from "./toast";

/**
 * A form bound to a server action. Submitting through onSubmit (not `action`)
 * keeps what was typed when the server rejects it.
 */
export function ActionForm(props: {
  action: (state: State, form: FormData) => Promise<State>;
  submit: string;
  children: React.ReactNode;
  resetOnSuccess?: boolean;
  /** Where to go once the server has accepted the form. */
  next?: string;
}) {
  const t = useTranslations();
  const [state, dispatch, pending] = useActionState(props.action, {} as State);
  const [, start] = useTransition();
  const [saves, setSaves] = useState(0);
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();
  useEffect(() => {
    if (!state.ok) return;
    if (props.resetOnSuccess) ref.current?.reset();
    if (props.next) router.push(props.next);
  }, [state, props.resetOnSuccess, props.next, router]);
  return (
    <form
      ref={ref}
      method="post"
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        setSaves((n) => n + 1);
        start(() => dispatch(data));
      }}
    >
      {props.children}
      {state.error && <p role="alert" className="text-destructive">{t(`errors.${state.error}`)}</p>}
      {state.ok && !pending && <Toast key={saves}>{t("common.saved")}</Toast>}
      <Button type="submit" disabled={pending}>{props.submit}</Button>
    </form>
  );
}

/** A one-tap action. With `confirm`, the first tap asks and the second does it. */
export function ActionButton(props: {
  action: () => Promise<State>;
  children: React.ReactNode;
  confirm?: string;
  label?: string;
  variant?: "default" | "outline" | "ghost" | "destructive" | "secondary";
  disabled?: boolean;
}) {
  const t = useTranslations();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<State["error"]>();
  const [pending, start] = useTransition();
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant={asking ? "destructive" : (props.variant ?? "outline")}
        aria-label={asking ? undefined : props.label}
        disabled={pending || props.disabled}
        className="h-auto min-h-12 whitespace-normal py-2"
        onClick={() => {
          if (props.confirm && !asking) return setAsking(true);
          start(async () => {
            const result = await props.action();
            setError(result?.error); // nothing comes back when the action redirects
            setAsking(false);
          });
        }}
      >
        {asking ? props.confirm : props.children}
      </Button>
      {asking && (
        <Button type="button" variant="ghost" onClick={() => setAsking(false)}>{t("common.cancel")}</Button>
      )}
      {error && <span role="alert" className="text-destructive">{t(`errors.${error}`)}</span>}
    </span>
  );
}
