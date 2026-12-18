import { getTranslations } from "next-intl/server";
import { addProduct, addTax, hideProduct, removeTax, saveBillingSettings, savePrinter } from "@/app/_actions/billing";
import { db } from "@/db";
import { formatLkr } from "@/domain/money";
import { can } from "@/domain/permissions";
import { requireWorkspace } from "@/domain/session";
import { CheckField, Field, PageTitle, Section, SelectField } from "@/ui/fields";
import { ActionButton, ActionForm } from "@/ui/form";

export default async function BillingSettings() {
  const { ctx, role } = await requireWorkspace("branch.manage");
  const t = await getTranslations();
  const data = await db.forContext(ctx, async (tx) => ({
    tenant: await tx.tenant.findUniqueOrThrow({ where: { id: ctx.tenantId } }),
    taxes: await tx.taxRate.findMany({ orderBy: { name: "asc" } }),
    products: await tx.product.findMany({ orderBy: { name: "asc" } }),
    branches: await tx.branch.findMany({ where: { active: true }, orderBy: { createdAt: "asc" } }),
    printers: await tx.printer.findMany(),
  }));
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{t("more.billing")}</PageTitle>
      {data.branches.map((b) => {
        const p = data.printers.find((x) => x.branchId === b.id);
        return (
          <Section key={b.id} title={`${t("billing.printer")} · ${b.name}`}>
            <ActionForm action={savePrinter.bind(null, b.id)} submit={t("common.save")}>
              <SelectField label={t("billing.paper")} name="widthMm" defaultValue={String(p?.widthMm ?? 58)} options={[{ value: "58", label: "58mm" }, { value: "80", label: "80mm" }]} />
              <SelectField label={t("billing.connection")} name="method" defaultValue={p?.method ?? "system"} options={["system", "bluetooth", "usb"].map((m) => ({ value: m, label: t(`billing.${m}`) }))} />
            </ActionForm>
          </Section>
        );
      })}
      <Section title={t("bill.products")}>
        <ul className="divide-y">
          {data.products.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2">
              <span className={p.hidden ? "text-muted-foreground line-through" : ""}>{p.name} · {formatLkr(p.priceCents)}</span>
              <ActionButton variant="ghost" action={hideProduct.bind(null, p.id, !p.hidden)}>{p.hidden ? t("services.show") : t("services.hide")}</ActionButton>
            </li>
          ))}
        </ul>
        <ActionForm action={addProduct} submit={t("common.add")} resetOnSuccess>
          <Field label={t("billing.productName")} name="name" required />
          <Field label={t("services.price")} name="price" inputMode="decimal" required />
        </ActionForm>
      </Section>
      {can(role, "salon.manage") && (
        <>
          <Section title={t("billing.tax")}>
            <ul>
              {data.taxes.map((x) => (
                <li key={x.id} className="flex items-center justify-between gap-2">
                  <span>{x.name} · {x.basisPoints / 100}%</span>
                  <ActionButton variant="ghost" confirm={t("common.confirmRemove")} action={removeTax.bind(null, x.id)}>{t("common.remove")}</ActionButton>
                </li>
              ))}
            </ul>
            <ActionForm action={addTax} submit={t("common.add")} resetOnSuccess>
              <Field label={t("billing.taxName")} name="name" required />
              <Field label={t("billing.percent")} name="percent" type="number" min={0} max={100} step="0.01" required />
            </ActionForm>
          </Section>
          <Section title={t("billing.receipt")}>
            <ActionForm action={saveBillingSettings} submit={t("common.save")}>
              <CheckField label={t("billing.inclusive")} name="taxInclusive" defaultChecked={data.tenant.taxInclusive} />
              <Field label={t("billing.footer")} name="receiptFooter" maxLength={200} defaultValue={data.tenant.receiptFooter ?? ""} />
            </ActionForm>
          </Section>
        </>
      )}
    </div>
  );
}
