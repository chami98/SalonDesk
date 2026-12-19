import { ArrowDown, ArrowUp, Clock } from "lucide-react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { addCategory, hideService, reorderService, saveServiceAction, addTemplate as applyTemplateAction } from "@/app/_actions/setup";
import { templateKeys } from "@/config/service-templates";
import { db, type TenantContext } from "@/db";
import { localName } from "@/domain/catalog";
import { formatLkr } from "@/domain/money";
import { Badge, Disclosure, Field, Section } from "@/ui/fields";
import { ActionButton, ActionForm } from "@/ui/form";
import { ServiceFields } from "./service-fields";

export async function ServicesPanel({ ctx }: { ctx: TenantContext }) {
  const t = await getTranslations();
  const locale = await getLocale();
  const categories = await db.forContext(ctx, (tx) =>
    tx.serviceCategory.findMany({
      orderBy: { sortOrder: "asc" },
      include: { services: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] } },
    }),
  );
  const options = categories.map((c) => ({ value: c.id, label: localName(c, locale) }));
  return (
    <div className="flex flex-col gap-4">
      <Disclosure summary={t("services.templates")} open={categories.length === 0}>
        <p className="text-sm text-muted-foreground">{t("services.templatesHint")}</p>
        <div className="grid grid-cols-2 gap-2">
          {templateKeys.map((k) => (
            <ActionButton key={k} action={applyTemplateAction.bind(null, k)}>{t(`services.template_${k}`)}</ActionButton>
          ))}
        </div>
      </Disclosure>

      {categories.length === 0 && <p className="text-center text-muted-foreground">{t("services.empty")}</p>}

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      {categories.map((c) => (
        <Section key={c.id} title={localName(c, locale)}>
          <ul className="divide-y">
            {c.services.map((s, i) => (
              <li key={s.id} className="flex items-center gap-1 rounded-lg py-1 transition-colors hover:bg-accent/60">
                <Link href={`/more/services/${s.id}`} className="flex min-h-12 min-w-0 flex-1 flex-wrap items-center gap-x-3 px-1">
                  <span className="min-w-0 flex-1 basis-32">
                    <span className={s.hidden ? "block text-muted-foreground line-through" : "block font-medium"}>{localName(s, locale)}</span>
                    <span className="flex items-center gap-1 text-sm text-muted-foreground">
                      <Clock className="size-3.5" aria-hidden />
                      {t("services.minutes", { n: s.durationMin + s.processingMin + s.finishMin })}
                      {s.hidden && <Badge>{t("services.hidden")}</Badge>}
                    </span>
                  </span>
                  <span className="font-semibold tabular-nums">
                    {s.priceFrom ? t("services.from", { price: formatLkr(s.priceCents) }) : formatLkr(s.priceCents)}
                  </span>
                </Link>
                <ActionButton variant="ghost" label={t("services.moveUp")} disabled={i === 0} action={reorderService.bind(null, s.id, "up")}>
                  <ArrowUp aria-hidden />
                </ActionButton>
                <ActionButton variant="ghost" label={t("services.moveDown")} disabled={i === c.services.length - 1} action={reorderService.bind(null, s.id, "down")}>
                  <ArrowDown aria-hidden />
                </ActionButton>
                <ActionButton variant="ghost" action={hideService.bind(null, s.id, !s.hidden)}>
                  {s.hidden ? t("services.show") : t("services.hide")}
                </ActionButton>
              </li>
            ))}
          </ul>
        </Section>
      ))}
      </div>

      {options.length > 0 && (
        <Disclosure summary={t("services.add")}>
          <ActionForm action={saveServiceAction.bind(null, null)} submit={t("services.add")} resetOnSuccess>
            <ServiceFields categories={options} />
          </ActionForm>
        </Disclosure>
      )}
      <Disclosure summary={t("services.addCategory")}>
        <ActionForm action={addCategory} submit={t("services.addCategory")} resetOnSuccess>
          <Field label={t("services.nameEn")} name="nameEn" required />
          <Field label={t("services.nameSi")} name="nameSi" lang="si" />
          <Field label={t("services.nameTa")} name="nameTa" lang="ta" />
        </ActionForm>
      </Disclosure>
    </div>
  );
}
