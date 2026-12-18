"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { payOnlineAction, slipAction } from "@/app/_actions/account";
import { resizeImage } from "@/lib/resize-image";
import { Button } from "@/ui/button";
import { Field, SelectField } from "@/ui/fields";

export function PayForm({ plans, online, bank }: { plans: { id: string; name: string; price: string }[]; online: boolean; bank: string }) {
  const t = useTranslations();
  const [planId, setPlan] = useState(plans[1]?.id ?? plans[0]!.id);
  const [months, setMonths] = useState(1);
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState<{ ok?: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className="flex flex-col gap-3">
      <SelectField label={t("plan.plan")} value={planId} onChange={(e) => setPlan(e.target.value)} options={plans.map((p) => ({ value: p.id, label: `${p.name} · ${p.price}` }))} />
      <SelectField label={t("plan.months")} value={String(months)} onChange={(e) => setMonths(Number(e.target.value))} options={[1, 3, 6, 12].map((n) => ({ value: String(n), label: String(n) }))} />
      {online && (
        <Button disabled={pending} onClick={() => start(async () => { const r = await payOnlineAction(planId, months); if (r?.error) setMessage({ text: t(`errors.${r.error}`) }); })}>
          {t("plan.payOnline")}
        </Button>
      )}
      <p className="text-sm whitespace-pre-line">{t("plan.bank")}{"\n"}{bank}</p>
      <Field label={t("plan.slip")} name="slip" type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      <Button
        variant="outline"
        disabled={pending || !file}
        onClick={() => start(async () => {
          try {
            const form = new FormData();
            form.set("planId", planId);
            form.set("months", String(months));
            form.set("file", new File([await resizeImage(file!, 1600)], "slip.jpg", { type: "image/jpeg" }));
            const r = await slipAction(form);
            setMessage(r.error ? { text: t(`errors.${r.error}`) } : { ok: true, text: t("plan.slipSent") });
          } catch {
            setMessage({ text: t("errors.invalid") });
          }
        })}
      >
        {t("plan.sendSlip")}
      </Button>
      {message && <p role={message.ok ? "status" : "alert"}>{message.text}</p>}
    </div>
  );
}
