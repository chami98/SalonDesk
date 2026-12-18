"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { confirmTotpAction, disableTotpAction, startTotpAction } from "@/app/actions";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";

export function TotpSettings({ enabled }: { enabled: boolean }) {
  const t = useTranslations();
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [backup, setBackup] = useState<string[] | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState(false);
  const [pending, start] = useTransition();

  const run = (work: () => Promise<boolean>) =>
    start(async () => {
      const ok = await work();
      setError(!ok);
      if (ok) setCode("");
    });

  const codeField = (label: string) => (
    <>
      <Label htmlFor="totp">{label}</Label>
      <Input id="totp" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" maxLength={20} />
      {error && <p role="alert" className="text-destructive">{t("auth.badCode")}</p>}
    </>
  );

  if (backup) {
    return (
      <div className="flex flex-col gap-3">
        <p role="status">{t("security.backupTitle")}</p>
        <ul className="grid grid-cols-2 gap-2 font-mono">
          {backup.map((c) => <li key={c} className="rounded-md bg-secondary p-2 text-center">{c}</li>)}
        </ul>
        <p className="font-semibold">{t("security.on")}</p>
      </div>
    );
  }

  if (enabled) {
    return (
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            const ok = await disableTotpAction(code);
            if (ok) setSetup(null);
            return ok;
          });
        }}
      >
        <p className="font-semibold">{t("security.on")}</p>
        {codeField(t("security.turnOff"))}
        <Button type="submit" variant="destructive" disabled={pending || !code}>{t("security.confirm")}</Button>
      </form>
    );
  }

  if (!setup) {
    return (
      <Button
        className="h-auto min-h-12 whitespace-normal py-2"
        disabled={pending}
        onClick={() => start(async () => setSetup(await startTotpAction()))}
      >
        {t("security.start")}
      </Button>
    );
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const codes = await confirmTotpAction(code);
          setBackup(codes);
          return codes !== null;
        });
      }}
    >
      <p>{t("security.scan")}</p>
      <Image src={setup.qr} alt="" width={240} height={240} unoptimized className="self-center rounded-md" />
      <p className="text-sm text-muted-foreground">{t("security.manualKey")}</p>
      <code data-testid="totp-secret" className="break-all rounded-md bg-secondary p-2">{setup.secret}</code>
      {codeField(t("auth.code"))}
      <Button type="submit" disabled={pending || !code}>{t("security.confirm")}</Button>
    </form>
  );
}
