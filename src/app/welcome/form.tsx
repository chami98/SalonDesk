"use client";

import { useTranslations } from "next-intl";
import { useState, useActionState } from "react";
import { createSalonAction } from "@/app/actions";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";

export function WelcomeForm() {
  const t = useTranslations("welcome");
  const [state, action, pending] = useActionState(createSalonAction, { error: false });
  // Controlled, so a validation error does not wipe what was typed.
  const [values, setValues] = useState({ yourName: "", salonName: "", branchName: "" });
  return (
    <form action={action} className="flex flex-col gap-4">
      {(["yourName", "salonName", "branchName"] as const).map((name) => (
        <div key={name} className="flex flex-col gap-2">
          <Label htmlFor={name}>{t(name)}</Label>
          <Input
            id={name}
            name={name}
            maxLength={80}
            required
            value={values[name]}
            onChange={(e) => setValues((v) => ({ ...v, [name]: e.target.value }))}
          />
        </div>
      ))}
      {state.error && <p role="alert" className="text-destructive">{t("invalid")}</p>}
      <Button type="submit" size="lg" disabled={pending}>{t("create")}</Button>
    </form>
  );
}
