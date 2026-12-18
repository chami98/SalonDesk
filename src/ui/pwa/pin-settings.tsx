"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/ui/button";
import { Field, Section } from "@/ui/fields";
import { setDevicePin } from "./lock";

export function PinSettings() {
  const t = useTranslations("lock");
  const [pin, setPin] = useState("");
  const [message, setMessage] = useState("");
  return (
    <Section title={t("title")}>
      <p className="text-sm text-muted-foreground">{t("hint")}</p>
      <Field label={t("newPin")} name="newPin" type="password" inputMode="numeric" autoComplete="off" maxLength={8} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
      <div className="grid grid-cols-2 gap-2">
        <Button disabled={pin.length < 4} onClick={async () => { await setDevicePin(pin); setPin(""); setMessage(t("set")); }}>{t("save")}</Button>
        <Button variant="outline" onClick={async () => { await setDevicePin(""); setMessage(t("removed")); }}>{t("remove")}</Button>
      </div>
      {message && <p role="status">{message}</p>}
    </Section>
  );
}
