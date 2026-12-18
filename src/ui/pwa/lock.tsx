"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { idbGet, idbSet } from "@/offline/idb";
import { useStore } from "@/offline/store";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";

const MAX_OFFLINE_DAYS = 7;
type Pin = { salt: string; hash: string };

async function digest(pin: string, salt: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: 100_000 }, key, 256);
  return Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function setDevicePin(pin: string) {
  const salt = crypto.randomUUID();
  await idbSet("pin", pin ? { salt, hash: await digest(pin, salt) } : null);
  sessionStorage.setItem("unlocked", "1");
}

/** Asks for the device PIN, and stops a device that has been offline too long. */
export function LockGate({ children }: { children: React.ReactNode }) {
  const t = useTranslations("lock");
  const { online, syncedAt } = useStore();
  const [pin, setPin] = useState<Pin | null>(null);
  const [locked, setLocked] = useState(false);
  const [value, setValue] = useState("");
  const [wrong, setWrong] = useState(0);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    void idbGet<Pin>("pin").then((p) => {
      if (p && !sessionStorage.getItem("unlocked")) {
        setPin(p);
        setLocked(true);
      }
    });
  }, []);

  if (!online && syncedAt && now - Date.parse(syncedAt) > MAX_OFFLINE_DAYS * 86_400_000) {
    return <p role="alert" className="rounded-xl border p-4">{t("tooLong", { days: MAX_OFFLINE_DAYS })}</p>;
  }
  if (!locked || !pin) return <>{children}</>;
  return (
    <form
      method="post"
      className="mx-auto flex max-w-xs flex-col gap-3 py-10"
      onSubmit={async (e) => {
        e.preventDefault();
        // Each wrong try waits longer.
        await new Promise((r) => setTimeout(r, Math.min(wrong * 1000, 10_000)));
        if ((await digest(value, pin.salt)) === pin.hash) {
          sessionStorage.setItem("unlocked", "1");
          setLocked(false);
        } else {
          setWrong(wrong + 1);
          setValue("");
        }
      }}
    >
      <label htmlFor="pin" className="font-semibold">{t("enter")}</label>
      <Input id="pin" type="password" inputMode="numeric" autoComplete="off" value={value} onChange={(e) => setValue(e.target.value)} autoFocus />
      {wrong > 0 && <p role="alert" className="text-destructive">{t("wrong")}</p>}
      <Button type="submit">{t("unlock")}</Button>
    </form>
  );
}
