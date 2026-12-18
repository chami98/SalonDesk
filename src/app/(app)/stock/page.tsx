import { Package } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { productAction, receiveAction, supplierAction, usageAction } from "@/app/_actions/stock";
import { formatLkr, toRupeeInput } from "@/domain/money";
import { requireWorkspace } from "@/domain/session";
import { stockPage } from "@/domain/stock";
import { Button } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { Badge, Disclosure, Field, PageTitle, Section, SelectField } from "@/ui/fields";
import { ActionForm } from "@/ui/form";

export default async function StockPage({ searchParams }: { searchParams: Promise<{ branch?: string }> }) {
  const workspace = await requireWorkspace("catalog.manage");
  const t = await getTranslations();
  const d = await stockPage(workspace, (await searchParams).branch);
  const products = d.products.map((p) => ({ value: p.id, label: `${p.name} (${p.unit})` }));
  const suppliers = [{ value: "", label: "—" }, ...d.suppliers.map((s) => ({ value: s.id, label: s.name }))];
  const fields = (p?: (typeof d.products)[number]) => (
    <>
      <Field label={t("billing.productName")} name="name" required maxLength={80} defaultValue={p?.name} />
      <SelectField label={t("stock.kind")} name="kind" defaultValue={p?.kind} options={[{ value: "retail", label: t("stock.retail") }, { value: "backbar", label: t("stock.backbar") }]} />
      <Field label={t("stock.unit")} name="unit" required maxLength={10} defaultValue={p?.unit ?? "item"} />
      <Field label={t("services.price")} name="price" inputMode="decimal" defaultValue={p ? toRupeeInput(p.priceCents) : "0"} />
      <Field label={t("stock.lowAt")} name="lowAt" type="number" min={0} defaultValue={p?.lowAt ?? 0} />
      <SelectField label={t("stock.supplier")} name="supplierId" defaultValue={p?.supplierId ?? ""} options={suppliers} />
    </>
  );

  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{t("more.stock")}</PageTitle>
      {d.branches.length > 1 && (
        <nav className="flex flex-wrap gap-2" aria-label={t("week.branch")}>
          {d.branches.map((b) => (
            <Button key={b.id} asChild variant={b.id === d.branch.id ? "default" : "outline"}>
              <Link href={`/stock?branch=${b.id}`}>{b.name}</Link>
            </Button>
          ))}
        </nav>
      )}
      {d.products.length === 0 && <EmptyState icon={Package} title={t("stock.none")} body={t("stock.noneBody")} />}
      {d.products.map((p) => (
        <Disclosure
          key={p.id}
          summary={
            <span className="flex w-full items-center justify-between gap-2">
              <span className="min-w-0 truncate">{p.name}</span>
              <span className="flex shrink-0 items-center gap-1">
                {p.low && <Badge>{t("stock.low")}</Badge>}
                {p.expiring.length > 0 && <Badge>{t("stock.expiring")}</Badge>}
                <strong>{p.onHand} {p.unit}</strong>
              </span>
            </span>
          }
        >
          <p className="text-sm text-muted-foreground">
            {p.kind === "retail" ? `${t("stock.retail")} · ${formatLkr(p.priceCents)}` : t("stock.backbar")}
            {p.expiring.map((e, i) => <span key={i}> · {t("stock.expires", { qty: e.qty, date: e.expiresOn })}</span>)}
          </p>
          <ActionForm action={productAction.bind(null, p.id)} submit={t("common.save")}>{fields(p)}</ActionForm>
        </Disclosure>
      ))}

      {d.products.length > 0 && (
        <Section title={t("stock.receive")}>
          <ActionForm action={receiveAction.bind(null, d.branch.id)} submit={t("common.save")} resetOnSuccess>
            <SelectField label={t("stock.product")} name="productId" options={products} />
            <SelectField label={t("stock.what")} name="reason" options={[{ value: "purchase", label: t("stock.delivery") }, { value: "adjust", label: t("stock.adjust") }]} />
            <Field label={t("events.qty")} name="qty" type="number" required hint={t("stock.qtyHint")} />
            <Field label={t("stock.expiry")} name="expiresOn" type="date" />
            <Field label={t("stock.cost")} name="cost" inputMode="decimal" />
            <SelectField label={t("money.paidFrom")} name="paidFrom" options={[{ value: "", label: t("stock.notRecorded") }, ...(["drawer", "petty", "bank"] as const).map((v) => ({ value: v, label: t(`money.from.${v}`) }))]} />
          </ActionForm>
        </Section>
      )}

      <Disclosure summary={t("stock.addProduct")}>
        <ActionForm action={productAction.bind(null, null)} submit={t("common.add")} resetOnSuccess>{fields()}</ActionForm>
      </Disclosure>

      {d.products.length > 0 && d.services.length > 0 && (
        <Section title={t("stock.usage")}>
          <ul className="divide-y">
            {d.usage.map((u) => (
              <li key={`${u.serviceId}${u.productId}`} className="py-1">
                {d.services.find((s) => s.id === u.serviceId)?.nameEn}: {u.qty} {d.products.find((p) => p.id === u.productId)?.unit} {d.products.find((p) => p.id === u.productId)?.name}
              </li>
            ))}
          </ul>
          <ActionForm action={usageAction} submit={t("common.save")} resetOnSuccess>
            <SelectField label={t("booking.services")} name="serviceId" options={d.services.map((s) => ({ value: s.id, label: s.nameEn }))} />
            <SelectField label={t("stock.product")} name="productId" options={products} />
            <Field label={t("stock.perService")} name="qty" type="number" min={0} required hint={t("stock.zeroRemoves")} />
          </ActionForm>
        </Section>
      )}

      <Section title={t("stock.suppliers")}>
        <ul className="divide-y">
          {d.suppliers.map((s) => (
            <li key={s.id} className="flex min-h-12 items-center justify-between gap-2">
              <span>{s.name}</span>
              {s.phone && <a className="underline" href={`tel:${s.phone}`}>{s.phone}</a>}
            </li>
          ))}
        </ul>
        <ActionForm action={supplierAction} submit={t("common.add")} resetOnSuccess>
          <Field label={t("special.name")} name="name" required maxLength={80} />
          <Field label={t("booking.phone")} name="phone" inputMode="tel" maxLength={20} />
        </ActionForm>
      </Section>
    </div>
  );
}
