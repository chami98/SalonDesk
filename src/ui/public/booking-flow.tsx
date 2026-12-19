"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { confirm, getSlots, sendBookingCode } from "@/app/_actions/public";
import { themeVars } from "@/config/themes";
import { formatLkr } from "@/domain/money";
import type { PublicSalon } from "@/domain/public";
import { toLkMobile } from "@/lib/phone";
import { colomboDate, fromMinutes } from "@/lib/time";
import { Button } from "@/ui/button";
import { CheckField, Field, SelectField } from "@/ui/fields";
import { LanguageSwitcher } from "@/ui/language-switcher";
import { SlotPicker } from "./slot-picker";

const STEPS = ["language", "services", "stylist", "time", "details"] as const;

export function BookingFlow({ salon, initialBranch }: { salon: PublicSalon; initialBranch?: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const name = (x: { nameEn: string; nameSi: string | null; nameTa: string | null }) =>
    (locale === "si" ? x.nameSi : locale === "ta" ? x.nameTa : null) || x.nameEn;

  const [step, setStep] = useState(0);
  const [branchId, setBranch] = useState(salon.branches.find((b) => b.id === initialBranch)?.id ?? salon.branches[0]?.id ?? "");
  const [picked, setPicked] = useState<string[]>([]);
  const [staffId, setStaff] = useState<string | null>(null);
  const [date, setDate] = useState(colomboDate());
  const [start, setStart] = useState<number | null>(null);
  const [who, setWho] = useState({ name: "", phone: "", code: "", marketing: false });
  const [codeSent, setCodeSent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const chosen = salon.services.filter((s) => picked.includes(s.id));
  const stylists = salon.team.filter((m) => m.branchIds.includes(branchId) && !picked.some((p) => m.cannot.includes(p)));
  const total = chosen.reduce((n, s) => n + s.priceCents, 0);
  const go = (n: number) => {
    setError("");
    setStep(n);
  };

  async function submit() {
    setError("");
    if (!who.name.trim() || !toLkMobile(who.phone)) return setError(t("public.needDetails"));
    setBusy(true);
    try {
      if (!codeSent) {
        const sent = await sendBookingCode(salon.slug, who.phone);
        if (!sent.ok) return setError(t(`errors.${sent.error}`));
        return setCodeSent(true);
      }
      const done = await confirm(salon.slug, {
        branchId, date, serviceIds: picked, staffId, start: start!, name: who.name, phone: who.phone, code: who.code.trim(), marketing: who.marketing,
      });
      if (done.ok) return window.location.assign(`/b/${done.value}?new=1`);
      if (done.error === "clash") {
        setStart(null);
        setCodeSent(false);
        setStep(3);
        return setError(t("public.taken"));
      }
      setError(t(done.error === "forbidden" ? "auth.badCode" : `errors.${done.error}`));
    } catch {
      setError(t("public.loadFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={themeVars(salon.page.theme, salon.page.accent) as React.CSSProperties} className="min-h-dvh bg-background text-foreground">
      <main className="mx-auto flex max-w-lg flex-col gap-4 px-4 py-6">
        <p className="text-center text-xl font-bold" style={{ color: "var(--accent-text)" }}>{salon.name}</p>
        <progress value={step + 1} max={STEPS.length} aria-label={t("setup.stepOf", { n: step + 1, total: STEPS.length })} className="h-2 w-full accent-primary" />
        <h1 className="text-2xl font-semibold">{t(`public.step_${STEPS[step]!}`)}</h1>

        {step === 0 && (
          <>
            <LanguageSwitcher />
            {salon.branches.length > 1 && (
              <SelectField label={t("week.branch")} value={branchId} onChange={(e) => { setBranch(e.target.value); setStaff(null); setStart(null); }} options={salon.branches.map((b) => ({ value: b.id, label: b.name }))} />
            )}
          </>
        )}
        {step === 1 &&
          salon.categories.map((c) => {
            const list = salon.services.filter((s) => s.categoryId === c.id);
            if (!list.length) return null;
            return (
              <fieldset key={c.id} className="flex flex-col gap-2">
                <legend className="mb-1 text-sm font-medium text-muted-foreground">{name(c)}</legend>
                {list.map((s) => {
                  const on = picked.includes(s.id);
                  return (
                    <Button
                      key={s.id}
                      type="button"
                      variant={on ? "default" : "outline"}
                      aria-pressed={on}
                      className="h-auto min-h-14 justify-between whitespace-normal py-2 text-left"
                      onClick={() => { setPicked(on ? picked.filter((x) => x !== s.id) : [...picked, s.id]); setStaff(null); setStart(null); }}
                    >
                      <span>{name(s)}<span className="block text-sm opacity-80">{t("services.minutes", { n: s.minutes })}</span></span>
                      <span className="shrink-0">{s.priceFrom ? t("services.from", { price: formatLkr(BigInt(s.priceCents)) }) : formatLkr(BigInt(s.priceCents))}</span>
                    </Button>
                  );
                })}
              </fieldset>
            );
          })}
        {step === 2 && (
          <div className="flex flex-col gap-2">
            {[{ id: null, name: t("public.anyStylist") }, ...stylists].map((m) => (
              <Button key={m.id ?? "any"} type="button" variant={staffId === m.id ? "default" : "outline"} aria-pressed={staffId === m.id} onClick={() => { setStaff(m.id); setStart(null); }}>
                {m.name}
              </Button>
            ))}
            {stylists.length === 0 && <p role="status" className="text-muted-foreground">{t("public.noOne")}</p>}
          </div>
        )}
        {step === 3 && (
          <SlotPicker
            date={date}
            onDate={(d) => { setDate(d); setStart(null); }}
            value={start}
            onPick={setStart}
            dependsOn={`${branchId}|${picked.join()}|${staffId}`}
            load={async (d) => {
              const r = await getSlots(salon.slug, { branchId, date: d, serviceIds: picked, staffId }).catch(() => null);
              return r?.ok ? r.value : null;
            }}
          />
        )}
        {step === 4 && (
          <form method="post" className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
            <p className="rounded-xl border bg-card shadow-card p-3">
              {chosen.map(name).join(", ")}
              <span className="block font-semibold">{date} · {start !== null && fromMinutes(start)} · {formatLkr(BigInt(total))}</span>
            </p>
            <Field label={t("booking.customerName")} name="name" autoComplete="name" value={who.name} onChange={(e) => setWho({ ...who, name: e.target.value })} />
            <Field label={t("booking.phone")} name="tel" inputMode="tel" autoComplete="tel" value={who.phone} readOnly={codeSent} onChange={(e) => setWho({ ...who, phone: e.target.value })} />
            <CheckField label={t("public.marketing", { salon: salon.name })} checked={who.marketing} onChange={(e) => setWho({ ...who, marketing: e.target.checked })} />
            <p className="text-sm text-muted-foreground">{t("public.privacy")}</p>
            {codeSent && <Field label={t("auth.code")} name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={who.code} onChange={(e) => setWho({ ...who, code: e.target.value })} />}
            {codeSent && <Button type="button" variant="ghost" onClick={() => setCodeSent(false)}>{t("auth.changeIdentifier")}</Button>}
            <Button type="submit" size="lg" disabled={busy}>{codeSent ? t("public.confirm") : t("auth.sendCode")}</Button>
          </form>
        )}

        {error && <p role="alert" className="text-destructive">{error}</p>}
        <div className="flex justify-between gap-2">
          {step > 0 ? <Button variant="ghost" onClick={() => go(step - 1)}>{t("common.back")}</Button> : <span />}
          {step < 4 && (
            <Button
              disabled={(step === 1 && !picked.length) || (step === 2 && !stylists.length) || (step === 3 && start === null)}
              onClick={() => go(step + 1)}
            >
              {t("setup.next")}
            </Button>
          )}
        </div>
      </main>
    </div>
  );
}
