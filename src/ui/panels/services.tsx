import { ArrowDown, ArrowUp } from "lucide-react";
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

      {categories.map((c) => (
        <Section key={c.id} title={localName(c, locale)}>
          <ul className="divide-y">
            {c.services.map((s, i) => (
              <li key={s.id} className="flex items-center gap-1 py-1">
                <Link href={`/more/services/${s.id}`} className="flex min-h-12 min-w-0 flex-1 flex-col justify-center">
                  <span className={s.hidden ? "text-muted-foreground line-through" : "font-medium"}>{localName(s, locale)}</span>
                  <span className="text-sm text-muted-foreground">
                    {s.priceFrom ? t("services.from", { price: formatLkr(s.priceCents) }) : formatLkr(s.priceCents)}
                    {" · "}
                    {t("services.minutes", { n: s.durationMin + s.processingMin + s.finishMin })}
                    {s.hidden && <> <Badge>{t("services.hidden")}</Badge></>}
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
