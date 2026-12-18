import { getTranslations } from "next-intl/server";
import { saveSalon } from "@/app/_actions/setup";
import { db, type TenantContext } from "@/db";
import { Field } from "@/ui/fields";
import { ActionForm } from "@/ui/form";

export async function SalonPanel({ ctx }: { ctx: TenantContext }) {
  const t = await getTranslations();
  const tenant = await db.forContext(ctx, (tx) => tx.tenant.findUniqueOrThrow({ where: { id: ctx.tenantId } }));
  return (
    <ActionForm action={saveSalon} submit={t("common.save")}>
      <Field label={t("welcome.salonName")} name="name" required maxLength={80} defaultValue={tenant.name} />
      <Field label={t("salon.phone")} name="phone" inputMode="tel" defaultValue={tenant.phone ?? ""} />
    </ActionForm>
  );
}
