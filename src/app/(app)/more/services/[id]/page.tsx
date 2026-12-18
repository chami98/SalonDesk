import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { saveOverride, saveServiceAction } from "@/app/_actions/setup";
import { db } from "@/db";
import { localName } from "@/domain/catalog";
import { toRupeeInput } from "@/domain/money";
import { requireWorkspace } from "@/domain/session";
import { CheckField, Disclosure, Field, PageTitle, Section } from "@/ui/fields";
import { ActionForm } from "@/ui/form";
import { ServiceFields } from "@/ui/panels/service-fields";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { ctx } = await requireWorkspace("catalog.manage");
  const { id } = await params;
  const t = await getTranslations();
  const locale = await getLocale();
  const data = await db.forContext(ctx, async (tx) => ({
    service: /^[0-9a-f-]{36}$/.test(id) ? await tx.service.findUnique({ where: { id }, include: { staff: true } }) : null,
    categories: await tx.serviceCategory.findMany({ orderBy: { sortOrder: "asc" } }),
    staff: await tx.staffProfile.findMany({ where: { active: true, bookable: true }, orderBy: { createdAt: "asc" } }),
  }));
  const { service } = data;
  if (!service) notFound();
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{localName(service, locale)}</PageTitle>
      <ActionForm action={saveServiceAction.bind(null, service.id)} submit={t("common.save")}>
        <ServiceFields values={service} categories={data.categories.map((c) => ({ value: c.id, label: localName(c, locale) }))} />
      </ActionForm>
      <Section title={t("services.perStylist")}>
        {data.staff.map((s) => {
          const o = service.staff.find((x) => x.staffId === s.id);
          return (
            <Disclosure key={s.id} summary={s.name}>
              <ActionForm action={saveOverride.bind(null, service.id, s.id)} submit={t("common.save")}>
                <CheckField label={t("services.offered")} name="offered" defaultChecked={o?.offered ?? true} />
                <Field label={t("services.price")} hint={t("services.sameIfEmpty")} name="price" inputMode="decimal" defaultValue={o?.priceCents != null ? toRupeeInput(o.priceCents) : ""} />
                <Field label={t("services.duration")} name="durationMin" type="number" min={5} max={720} defaultValue={o?.durationMin ?? ""} />
              </ActionForm>
            </Disclosure>
          );
        })}
      </Section>
    </div>
  );
}
