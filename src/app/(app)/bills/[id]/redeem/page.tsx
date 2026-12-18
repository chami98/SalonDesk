import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { redeemAction } from "@/app/_actions/loyalty";
import { redeemOptions } from "@/domain/loyalty";
import { formatLkr } from "@/domain/money";
import { requireWorkspace } from "@/domain/session";
import { Field, PageTitle, Section, SelectField } from "@/ui/fields";
import { ActionForm } from "@/ui/form";

export default async function RedeemPage({ params }: { params: Promise<{ id: string }> }) {
  const workspace = await requireWorkspace("bill.create");
  const { id } = await params;
  const o = await redeemOptions(workspace, id);
  if (!o) notFound();
  const t = await getTranslations();
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{t("loyalty.redeem")}</PageTitle>
      <p>{o.bill.number} · {t("receipt.balance")}: <strong>{formatLkr(o.due)}</strong></p>
      {o.due > 0n && (
        <>
          <Section title={t("loyalty.voucher")}>
            <ActionForm action={redeemAction.bind(null, id)} submit={t("loyalty.use")}>
              <input type="hidden" name="type" value="voucher" />
              <Field label={t("loyalty.code")} name="code" required autoComplete="off" autoCapitalize="characters" />
            </ActionForm>
          </Section>
          {o.points > 0 && (
            <Section title={t("loyalty.points")}>
              <p>{t("loyalty.has", { points: o.points, value: formatLkr(BigInt(o.points * o.pointValueCents)) })}</p>
              <ActionForm action={redeemAction.bind(null, id)} submit={t("loyalty.use")}>
                <input type="hidden" name="type" value="points" />
                <Field label={t("loyalty.points")} name="points" type="number" min={1} max={o.points} required
                  defaultValue={Math.min(o.points, Math.ceil(Number(o.due) / o.pointValueCents))} />
              </ActionForm>
            </Section>
          )}
          {o.packages.length > 0 && (
            <Section title={t("loyalty.packages")}>
              <ActionForm action={redeemAction.bind(null, id)} submit={t("loyalty.use")}>
                <input type="hidden" name="type" value="package" />
                <SelectField label={t("loyalty.packages")} name="packageId"
                  options={o.packages.map((p) => ({ value: p.id, label: `${p.name} (${t("loyalty.left", { n: p.usesLeft })})` }))} />
              </ActionForm>
            </Section>
          )}
        </>
      )}
    </div>
  );
}
