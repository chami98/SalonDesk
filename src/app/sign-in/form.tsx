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

type Target = { kind: "email" | "phone"; value: string };

export function SignInForm() {
  const t = useTranslations("auth");
  const [target, setTarget] = useState<Target | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(work: () => Promise<{ error: { status: number } | null }>, onOk: () => void) {
    setBusy(true);
    setError("");
    try {
      const { error } = await work();
      if (!error) return onOk();
      setError(t(error.status === 429 ? "tooMany" : error.status >= 500 ? "failed" : "badCode"));
    } catch {
      setError(t("failed"));
    } finally {
      setBusy(false);
    }
  }

  function send(form: FormData) {
    const raw = String(form.get("identifier") ?? "").trim();
    const phone = toLkMobile(raw);
    const next: Target | null = phone
      ? { kind: "phone", value: phone }
      : /^\S+@\S+\.\S+$/.test(raw)
        ? { kind: "email", value: raw.toLowerCase() }
        : null;
    if (!next) return setError(t("invalidIdentifier"));
    void run(
      () =>
        next.kind === "phone"
          ? client.phoneNumber.sendOtp({ phoneNumber: next.value })
          : client.emailOtp.sendVerificationOtp({ email: next.value, type: "sign-in" }),
      () => setTarget(next),
    );
  }

  function verify(form: FormData) {
    if (!target) return;
    const code = String(form.get("code") ?? "").replace(/\s/g, "");
    void run(
      () =>
        target.kind === "phone"
          ? client.phoneNumber.verify({ phoneNumber: target.value, code })
          : client.signIn.emailOtp({ email: target.value, otp: code }),
      // A full load, so server components see the new session cookie.
      () => window.location.assign("/today"),
    );
  }

  return (
    <form
      noValidate
      method="post"
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        if (target) verify(form);
        else send(form);
      }}
    >
      {target ? (
        <>
          <p role="status">{t("codeSent", { to: target.value })}</p>
          <Label htmlFor="code">{t("code")}</Label>
          <Input key="code" id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus />
        </>
      ) : (
        <>
          <Label htmlFor="identifier">{t("identifier")}</Label>
          <Input key="identifier" id="identifier" name="identifier" autoComplete="username" aria-describedby="hint" autoFocus />
          <p id="hint" className="text-sm text-muted-foreground">{t("identifierHint")}</p>
        </>
      )}
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <Button type="submit" size="lg" disabled={busy}>
        {target ? t("verify") : t("sendCode")}
      </Button>
      {target && (
        <Button type="button" variant="ghost" className="h-auto whitespace-normal py-3" onClick={() => { setTarget(null); setError(""); }}>
          {t("changeIdentifier")}
        </Button>
      )}
    </form>
  );
}
