"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { campaignAction, previewAction } from "@/app/_actions/messaging";
import { CAMPAIGN_TEMPLATES } from "@/config/campaign-templates";
import type { Language } from "@/config/message-templates";
import { formatLkr } from "@/domain/money";
import { Button } from "@/ui/button";
import { PageTitle, SelectField, TextArea } from "@/ui/fields";

type Preview = NonNullable<Awaited<ReturnType<typeof previewAction>>["preview"]>;
type Audience = Parameters<typeof previewAction>[0];

export function Campaign() {
  const t = useTranslations();
  const locale = useLocale() as Language;
  const [audience, setAudience] = useState<Audience>("all");
  const [body, setBody] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [message, setMessage] = useState<{ ok?: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const edit = () => {
    setPreview(null);
    setMessage(null);
  };

  return (
    <div className="flex flex-col gap-3">
      <PageTitle>{t("more.marketing")}</PageTitle>
      <p className="text-sm text-muted-foreground">{t("marketing.consentOnly")}</p>
      <SelectField label={t("marketing.audience")} value={audience} onChange={(e) => { setAudience(e.target.value as Audience); edit(); }}
        options={(["all", "recent", "inactive"] as const).map((a) => ({ value: a, label: t(`marketing.${a}`) }))} />
      <SelectField label={t("marketing.startFrom")} value="" onChange={(e) => {
          const key = e.target.value as keyof typeof CAMPAIGN_TEMPLATES;
          if (CAMPAIGN_TEMPLATES[key]) { setBody(CAMPAIGN_TEMPLATES[key][locale]); edit(); }
        }}
        options={[{ value: "", label: t("marketing.ownWords") }, ...Object.keys(CAMPAIGN_TEMPLATES).map((k) => ({ value: k, label: t(`marketing.season.${k}`) }))]} />
      <TextArea label={t("marketing.message")} name="body" maxLength={500} value={body} onChange={(e) => { setBody(e.target.value); edit(); }} />
      <p className="text-sm text-muted-foreground">{t("marketing.nameHint")}</p>
      <Button
        variant="outline"
        disabled={pending || body.trim().length < 5}
        onClick={() => start(async () => {
          const r = await previewAction(audience, body);
          if (r.preview) setPreview(r.preview);
          else setMessage({ text: t(`errors.${r.error}`) });
        })}
      >
        {t("marketing.preview")}
      </Button>
      {preview && (
        <section className="flex flex-col gap-2 rounded-xl border bg-card shadow-card p-3" aria-label={t("marketing.preview")}>
          <p className="whitespace-pre-wrap break-words" data-testid="sample">{preview.sample}</p>
          <p>{t("marketing.size", { length: preview.length, parts: preview.segments })}{preview.unicode && ` · ${t("marketing.unicode")}`}</p>
          <p className="font-semibold">{t("marketing.cost", { people: preview.recipients, parts: preview.totalSegments, cost: formatLkr(BigInt(preview.costCents)) })}</p>
          {preview.overCap && <p role="alert" className="text-destructive">{t("marketing.overCap")}</p>}
          <Button
            disabled={pending || preview.recipients === 0}
            onClick={() => start(async () => {
              const r = await campaignAction(audience, body);
              setMessage(r.error ? { text: t(`errors.${r.error}`) } : { ok: true, text: t("marketing.queued") });
              if (r.ok) setPreview(null);
            })}
          >
            {t("marketing.send", { people: preview.recipients })}
          </Button>
        </section>
      )}
      {message && <p role={message.ok ? "status" : "alert"}>{message.text}</p>}
    </div>
  );
}
