"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { verifyTotpAction } from "@/app/actions";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";

export function VerifyForm() {
  const t = useTranslations();
  const [state, action, pending] = useActionState(verifyTotpAction, { error: false });
  return (
    <form action={action} className="flex flex-col gap-4">
      <Label htmlFor="code">{t("mfa.prompt")}</Label>
      <Input id="code" name="code" autoComplete="one-time-code" maxLength={20} autoFocus required />
      {state.error && <p role="alert" className="text-destructive">{t("auth.badCode")}</p>}
      <Button type="submit" size="lg" disabled={pending}>{t("auth.verify")}</Button>
    </form>
  );
}
