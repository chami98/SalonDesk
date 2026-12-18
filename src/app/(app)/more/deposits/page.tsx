import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { paymentSettingsAction } from "@/app/_actions/deposits";
import { paymentSettings } from "@/domain/deposits";
import { toRupeeInput } from "@/domain/money";
import { requireWorkspace } from "@/domain/session";
import { CheckField, Field, PageTitle, Section, TextArea } from "@/ui/fields";
import { ActionForm } from "@/ui/form";

export default async function DepositSettings() {
  const workspace = await requireWorkspace("salon.manage");
  const t = await getTranslations();
  const s = await paymentSettings(workspace);
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{t("more.depositRules")}</PageTitle>
      <p className="text-sm text-muted-foreground">
        {t("deposit.perService")} <Link href="/more/services" className="underline">{t("more.services")}</Link>
      </p>
      <ActionForm action={paymentSettingsAction} submit={t("common.save")}>
        <Section title={t("deposit.rules")}>
          <Field label={t("deposit.noShows")} name="noShowThreshold" type="number" min={0} max={20} required defaultValue={s?.noShowThreshold ?? 0} />
          <Field label={t("deposit.noShowAmount")} name="noShowDeposit" inputMode="decimal" defaultValue={toRupeeInput(s?.noShowDepositCents ?? 0n)} />
          <Field label={t("deposit.hold")} name="holdHours" type="number" min={0} max={168} required defaultValue={s?.holdHours ?? 24} />
        </Section>
        <Section title={t("deposit.ways")}>
          <TextArea label={t("deposit.bank")} name="bankDetails" maxLength={400} defaultValue={s?.bankDetails ?? ""} />
          <Field label={t("deposit.qr")} name="qr" type="file" accept="image/png,image/jpeg,image/webp" hint={s?.qrImageId ? t("deposit.qrSaved") : undefined} />
          <Field label={t("deposit.merchantId")} name="payhereMerchantId" autoComplete="off" defaultValue={s?.payhereMerchantId ?? ""} />
          <Field label={t("deposit.merchantSecret")} name="payhereSecret" type="password" autoComplete="off" hint={s?.hasSecret ? t("deposit.secretSaved") : undefined} />
          <CheckField label={t("deposit.sandbox")} name="payhereSandbox" defaultChecked={s?.payhereSandbox ?? true} />
        </Section>
      </ActionForm>
    </div>
  );
}
