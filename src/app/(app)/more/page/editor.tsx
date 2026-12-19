"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { PUBLIC_THEMES, SECTIONS, THEMES, type ThemeName } from "@/config/themes";
import type { PublicSalon } from "@/domain/public";
import { resizeImage } from "@/lib/resize-image";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { CheckField, Field, SelectField, TextArea } from "@/ui/fields";
import { SalonView } from "@/ui/public/salon-view";
import { savePageAction, uploadImage } from "./actions";

export function PageEditor({ initial }: { initial: PublicSalon }) {
  const t = useTranslations();
  const [page, setPage] = useState(initial.page);
  const [wide, setWide] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof PublicSalon["page"]>(key: K, value: PublicSalon["page"][K]) => {
    setPage((p) => ({ ...p, [key]: value }));
    setMessage(null);
  };

  async function upload(file: File, maxSide: number, done: (id: string) => void, transparent: boolean) {
    setBusy(true);
    setMessage(null);
    try {
      const form = new FormData();
      const small = await resizeImage(file, maxSide, transparent);
      form.set("file", new File([small], "image", { type: small.type }));
      const r = await uploadImage(form);
      if (r.id) done(r.id);
      else setMessage({ ok: false, text: t(`errors.${r.error ?? "invalid"}`) });
    } catch {
      setMessage({ ok: false, text: t("errors.invalid") });
    } finally {
      setBusy(false);
    }
  }

  const picker = (label: string, maxSide: number, done: (id: string) => void, transparent = false) => (
    <label className="flex flex-col gap-1">
      <span className="text-sm font-medium">{label}</span>
      <input
        type="file"
        accept="image/*"
        disabled={busy}
        className="min-h-12 text-sm file:mr-3 file:min-h-12 file:rounded-md file:border file:bg-secondary file:px-3"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void upload(f, maxSide, done, transparent);
          e.target.value = "";
        }}
      />
    </label>
  );
  const text = (key: "instagram" | "facebook" | "tiktok" | "whatsapp", label: string) => (
    <Field label={label} name={key} value={page[key] ?? ""} onChange={(e) => set(key, e.target.value)} />
  );

  return (
    <div className="flex flex-col gap-4">
      <SelectField label={t("page.theme")} value={page.theme} onChange={(e) => set("theme", e.target.value as ThemeName)} options={PUBLIC_THEMES.map((k) => ({ value: k, label: k in THEMES ? t(`page.theme_${k}`) : t(`theme.${k}`) }))} />
      <label className="flex items-center gap-3">
        <input type="color" value={page.accent} onChange={(e) => set("accent", e.target.value)} className="h-12 w-20" />
        {t("page.accent")}
      </label>
      {picker(t("page.cover"), 1600, (id) => set("coverId", id))}
      {page.coverId && <Button variant="ghost" onClick={() => set("coverId", null)}>{t("page.removeCover")}</Button>}
      {picker(t("page.logo"), 400, (id) => set("logoId", id), true)}
      {page.logoId && <Button variant="ghost" onClick={() => set("logoId", null)}>{t("page.removeLogo")}</Button>}
      <Field label={t("page.tagline")} name="tagline" maxLength={120} value={page.tagline ?? ""} onChange={(e) => set("tagline", e.target.value)} />
      <TextArea label={t("page.about")} maxLength={2000} value={page.about ?? ""} onChange={(e) => set("about", e.target.value)} />
      {picker(t("page.addPhoto"), 1200, (id) => setPage((p) => ({ ...p, galleryIds: [...p.galleryIds, id].slice(0, 12) })))}
      {page.galleryIds.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {page.galleryIds.map((id) => (
            <div key={id} className="flex flex-col gap-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/media/${id}`} alt="" className="aspect-square w-full rounded-md object-cover" />
              <Button variant="ghost" onClick={() => set("galleryIds", page.galleryIds.filter((x) => x !== id))}>{t("common.remove")}</Button>
            </div>
          ))}
        </div>
      )}
      <fieldset>
        <legend className="text-sm font-medium">{t("page.sections")}</legend>
        {SECTIONS.map((s) => (
          <CheckField key={s} label={t(`page.section_${s}`)} checked={!page.hidden.includes(s)} onChange={(e) => set("hidden", e.target.checked ? page.hidden.filter((x) => x !== s) : [...page.hidden, s])} />
        ))}
      </fieldset>
      {text("instagram", "Instagram")}
      {text("facebook", "Facebook")}
      {text("tiktok", "TikTok")}
      {text("whatsapp", "WhatsApp")}
      {message && <p role={message.ok ? "status" : "alert"} className={message.ok ? "text-primary" : "text-destructive"}>{message.text}</p>}
      <Button
        size="lg"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const r = await savePageAction(page);
          setBusy(false);
          setMessage(r.ok ? { ok: true, text: t("common.saved") } : { ok: false, text: t(`errors.${r.error ?? "invalid"}`) });
        }}
      >
        {t("common.save")}
      </Button>

      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-lg font-semibold">{t("page.preview")}</h2>
        {[false, true].map((w) => (
          <Button key={String(w)} variant={wide === w ? "default" : "outline"} aria-pressed={wide === w} onClick={() => setWide(w)}>
            {t(w ? "page.desktop" : "page.phone")}
          </Button>
        ))}
      </div>
      <div className="max-h-[32rem] overflow-auto rounded-xl border" inert>
        <div className={cn("mx-auto", wide ? "w-[1024px] origin-top-left scale-50" : "w-full max-w-[360px]")}>
          <SalonView salon={{ ...initial, page }} preview />
        </div>
      </div>
    </div>
  );
}
