import { getTranslations } from "next-intl/server";
import { hidePackageAction, packageAction } from "@/app/_actions/events";
import { db } from "@/db";
import { KINDS } from "@/domain/events";
import { formatLkr } from "@/domain/money";
import { requireWorkspace } from "@/domain/session";
import { Field, PageTitle, Section, SelectField, TextArea } from "@/ui/fields";
import { ActionButton, ActionForm } from "@/ui/form";

export default async function PackagesPage() {
  const { ctx } = await requireWorkspace("catalog.manage");
  const t = await getTranslations();
  const packages = await db.forContext(ctx, (tx) => tx.eventPackage.findMany({ orderBy: [{ kind: "asc" }, { name: "asc" }] }));
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{t("more.packages")}</PageTitle>
      <ul className="divide-y rounded-xl border bg-card shadow-card empty:hidden">
        {packages.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-2 p-3">
            <span className={p.hidden ? "text-muted-foreground line-through" : ""}>
              <span className="font-medium">{p.name}</span> · {t(`events.kind.${p.kind}`)} · {formatLkr(p.priceCents)}
              <span className="block whitespace-pre-line text-sm text-muted-foreground">{p.includes}</span>
            </span>
            <ActionButton variant="ghost" action={hidePackageAction.bind(null, p.id, !p.hidden)}>{p.hidden ? t("services.show") : t("services.hide")}</ActionButton>
          </li>
        ))}
      </ul>
      <Section title={t("events.addPackage")}>
        <ActionForm action={packageAction} submit={t("common.add")} resetOnSuccess>
          <SelectField label={t("events.occasion")} name="kind" options={KINDS.map((k) => ({ value: k, label: t(`events.kind.${k}`) }))} />
          <Field label={t("special.name")} name="name" required maxLength={80} />
          <TextArea label={t("events.includes")} name="includes" maxLength={1000} />
          <Field label={t("services.price")} name="price" inputMode="decimal" required />
          <Field label={t("services.duration")} name="duration" type="number" min={5} max={720} required defaultValue={120} />
        </ActionForm>
      </Section>
    </div>
  );
}
