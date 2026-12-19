"use client";

import { MapPin, MessageCircle, Phone } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { publicTheme } from "@/config/themes";
import { formatLkr } from "@/domain/money";
import type { PublicSalon } from "@/domain/public";
import { fromMinutes } from "@/lib/time";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";

const WEEK = [1, 2, 3, 4, 5, 6, 0];

export const socialUrl = (base: string, value: string) => (value.startsWith("https://") ? value : `${base}${value.replace(/^@/, "")}`);

/** The public page. Used by the real page and by the editor's live preview. */
export function SalonView({ salon, preview = false, branchId }: { salon: PublicSalon; preview?: boolean; branchId?: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const name = (x: { nameEn: string; nameSi: string | null; nameTa: string | null }) =>
    (locale === "si" ? x.nameSi : locale === "ta" ? x.nameTa : null) || x.nameEn;
  const { page } = salon;
  const show = (s: string) => !page.hidden.includes(s);
  const img = (id: string) => `/media/${id}`;
  const card = "rounded-xl border bg-card shadow-card p-4 flex flex-col gap-2";
  const branches = branchId && salon.branches.some((b) => b.id === branchId) ? salon.branches.filter((b) => b.id === branchId) : salon.branches;
  const socials = [
    page.instagram && { label: "Instagram", href: socialUrl("https://instagram.com/", page.instagram) },
    page.facebook && { label: "Facebook", href: socialUrl("https://facebook.com/", page.facebook) },
    page.tiktok && { label: "TikTok", href: socialUrl("https://tiktok.com/@", page.tiktok) },
  ].filter((x): x is { label: string; href: string } => Boolean(x));
  const book = `/${salon.slug}/book${branchId ? `?b=${branchId}` : ""}`;

  const look = publicTheme(page.theme, page.accent);
  return (
    <div style={look.style as React.CSSProperties} className={cn(look.className, "bg-background text-foreground", !preview && "min-h-dvh")}>
      {page.coverId && (
        // eslint-disable-next-line @next/next/no-img-element -- already resized before upload
        <img src={img(page.coverId)} alt="" className="h-48 w-full object-cover" />
      )}
      <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-6">
        <header className="flex flex-col items-center gap-2 text-center">
          {page.logoId && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={img(page.logoId)} alt="" className="size-20 rounded-full border object-cover" />
          )}
          <h1 className="text-3xl font-bold break-words" style={{ color: "var(--accent-text)" }}>{salon.name}</h1>
          {page.tagline && <p className="text-muted-foreground">{page.tagline}</p>}
        </header>
        <Button asChild size="lg">
          <a href={preview ? "#" : book}>{t("public.bookNow")}</a>
        </Button>
        {page.about && <p className="whitespace-pre-line">{page.about}</p>}

        {show("services") && salon.services.length > 0 && (
          <section className={card}>
            <h2 className="text-lg font-semibold">{t("more.services")}</h2>
            {salon.categories.map((c) => {
              const list = salon.services.filter((s) => s.categoryId === c.id);
              if (!list.length) return null;
              return (
                <div key={c.id}>
                  <h3 className="mt-2 text-sm font-medium text-muted-foreground">{name(c)}</h3>
                  <ul className="divide-y">
                    {list.map((s) => (
                      <li key={s.id} className="flex justify-between gap-3 py-2">
                        <span>{name(s)} <span className="text-sm text-muted-foreground">· {t("services.minutes", { n: s.minutes })}</span></span>
                        <span className="shrink-0 font-medium">
                          {s.priceFrom ? t("services.from", { price: formatLkr(BigInt(s.priceCents)) }) : formatLkr(BigInt(s.priceCents))}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </section>
        )}
        {show("gallery") && page.galleryIds.length > 0 && (
          <section className="grid grid-cols-3 gap-2" aria-label={t("public.gallery")}>
            {page.galleryIds.map((id) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={id} src={img(id)} alt="" loading="lazy" className="aspect-square w-full rounded-lg object-cover" />
            ))}
          </section>
        )}
        {show("team") && salon.team.length > 0 && (
          <section className={card}>
            <h2 className="text-lg font-semibold">{t("public.team")}</h2>
            <ul className="flex flex-wrap gap-2">
              {salon.team.map((m) => (
                <li key={m.id} className="rounded-full border px-3 py-1">{m.name}{m.title && <span className="text-muted-foreground"> · {m.title}</span>}</li>
              ))}
            </ul>
          </section>
        )}
        {branches.map((b) => (
          <section key={b.id} className={card}>
            <h2 className="text-lg font-semibold">{b.name}</h2>
            {show("hours") && (
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 text-sm">
                {WEEK.map((w) => {
                  const h = b.hours.find((x) => x.weekday === w);
                  return (
                    <div key={w} className="contents">
                      <dt>{t(`week.d${w}`)}</dt>
                      <dd className="text-right text-muted-foreground">{h ? `${fromMinutes(h.openMin)} – ${fromMinutes(h.closeMin)}` : t("public.closed")}</dd>
                    </div>
                  );
                })}
              </dl>
            )}
            {show("location") && (
              <>
                <p className="text-muted-foreground">{[b.address, b.city].filter(Boolean).join(", ")}</p>
                <div className="flex flex-wrap gap-2">
                  {(b.phone ?? salon.phone) && (
                    <Button asChild variant="outline"><a href={`tel:${b.phone ?? salon.phone}`}><Phone aria-hidden />{t("public.call")}</a></Button>
                  )}
                  {b.mapUrl && (
                    <Button asChild variant="outline"><a href={b.mapUrl} target="_blank" rel="noreferrer"><MapPin aria-hidden />{t("public.directions")}</a></Button>
                  )}
                </div>
              </>
            )}
          </section>
        ))}
        {(socials.length > 0 || page.whatsapp) && (
          <div className="flex flex-wrap justify-center gap-2">
            {page.whatsapp && (
              <Button asChild variant="outline">
                <a href={`https://wa.me/${page.whatsapp.replace(/\D/g, "").replace(/^0/, "94")}`} target="_blank" rel="noreferrer"><MessageCircle aria-hidden />WhatsApp</a>
              </Button>
            )}
            {socials.map((s) => (
              <Button key={s.label} asChild variant="outline"><a href={s.href} target="_blank" rel="noreferrer">{s.label}</a></Button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
