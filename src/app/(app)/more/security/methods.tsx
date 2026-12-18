"use client";

import { createAuthClient } from "better-auth/react";
import { emailOTPClient, phoneNumberClient } from "better-auth/client/plugins";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toLkMobile } from "@/lib/phone";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";

const client = createAuthClient({ plugins: [emailOTPClient(), phoneNumberClient()] });

/** Adds a phone number or email to this account, proven with a code. */
export function AddMethod({ kind }: { kind: "phone" | "email" }) {
  const t = useTranslations();
  const [value, setValue] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError("");
    const target = kind === "phone" ? toLkMobile(value) : /^\S+@\S+\.\S+$/.test(value.trim()) ? value.trim().toLowerCase() : null;
    if (!target) return setError(t("auth.invalidIdentifier"));
    setBusy(true);
    const { error } = sent
      ? kind === "phone"
        ? await client.phoneNumber.verify({ phoneNumber: sent, code, updatePhoneNumber: true })
        : await client.emailOtp.changeEmail({ newEmail: sent, otp: code })
      : kind === "phone"
        ? await client.phoneNumber.sendOtp({ phoneNumber: target })
        : await client.emailOtp.requestEmailChange({ newEmail: target });
    setBusy(false);
    if (error) {
      return setError(t(error.code === "NOT_FRESH" ? "security.signInAgain" : error.status === 429 ? "auth.tooMany" : "security.cannotAdd"));
    }
    if (sent) window.location.reload();
    else setSent(target);
  }

  const id = `add-${kind}`;
  return (
    <form
      method="post"
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <Label htmlFor={id}>{sent ? t("auth.codeSent", { to: sent }) : t(kind === "phone" ? "security.addPhone" : "security.addEmail")}</Label>
      {sent ? (
        <Input key="code" id={id} value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={6} />
      ) : (
        <Input key="value" id={id} value={value} onChange={(e) => setValue(e.target.value)} inputMode={kind === "phone" ? "tel" : "email"} />
      )}
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <Button type="submit" variant="outline" disabled={busy}>{sent ? t("auth.verify") : t("auth.sendCode")}</Button>
    </form>
  );
}
