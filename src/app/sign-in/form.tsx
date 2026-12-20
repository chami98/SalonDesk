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

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-5 shrink-0">
      <path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.3h6c-.3 1.4-1 2.5-2.200 3.3v2.8h3.600c2.100-1.900 3.200-4.800 3.200-8.200z" />
      <path fill="#34A853" d="M12 23c3 0 5.500-1 7.300-2.700l-3.600-2.800c-1 .7-2.200 1.100-3.700 1.100-2.900 0-5.300-1.900-6.200-4.500H2.100v2.800C3.900 20.500 7.700 23 12 23z" />
      <path fill="#FBBC05" d="M5.800 14.1a6.600 6.600 0 0 1 0-4.2V7.100H2.100a11 11 0 0 0 0 9.800z" />
      <path fill="#EA4335" d="M12 5.400c1.600 0 3.100.6 4.200 1.700l3.200-3.200A11 11 0 0 0 2.100 7.100l3.700 2.800c.9-2.600 3.300-4.500 6.200-4.500z" />
    </svg>
  );
}

export function SignInForm({ google, googleFailed }: { google: boolean; googleFailed: boolean }) {
  const t = useTranslations("auth");
  const [target, setTarget] = useState<Target | null>(null);
  const [error, setError] = useState(googleFailed ? t("googleFailed") : "");
  const [busy, setBusy] = useState(false);

  async function run(work: () => Promise<{ error: { status: number; code?: string } | null }>, onOk: () => void) {
    setBusy(true);
    setError("");
    try {
      const { error } = await work();
      if (!error) return onOk();
      if (error.code === "EMAIL_UNAVAILABLE") return setError(t("emailUnavailable"));
      if (error.code === "SMS_UNAVAILABLE") return setError(t("smsUnavailable"));
      setError(t(error.status === 429 ? "tooMany" : error.status >= 500 ? "failed" : "badCode"));
    } catch {
      setError(t("failed"));
    } finally {
      setBusy(false);
    }
  }

  function withGoogle() {
    // The library moves the browser to Google when this succeeds.
    void run(() => client.signIn.social({ provider: "google", callbackURL: "/today", errorCallbackURL: "/sign-in" }), () => {});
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
      {!target && google && (
        <>
          <p className="flex items-center gap-3 text-sm text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">{t("or")}</p>
          <Button type="button" variant="outline" size="lg" disabled={busy} onClick={withGoogle}>
            <GoogleMark />
            {t("google")}
          </Button>
        </>
      )}
      {target && (
        <Button type="button" variant="ghost" className="h-auto whitespace-normal py-3" onClick={() => { setTarget(null); setError(""); }}>
          {t("changeIdentifier")}
        </Button>
      )}
    </form>
  );
}
