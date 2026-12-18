import { getTranslations } from "next-intl/server";
import { toRupeeInput } from "@/domain/money";
import { CheckField, Field, SelectField } from "@/ui/fields";

type Values = {
  categoryId: string; nameEn: string; nameSi: string | null; nameTa: string | null;
  durationMin: number; processingMin: number; finishMin: number; bufferMin: number;
  priceCents: bigint; depositCents?: bigint; priceFrom: boolean;
};

export async function ServiceFields({ values, categories }: { values?: Values; categories: { value: string; label: string }[] }) {
  const t = await getTranslations("services");
  const number = { type: "number", inputMode: "numeric", min: 0, max: 720 } as const;
  return (
    <>
      <SelectField label={t("category")} name="categoryId" options={categories} defaultValue={values?.categoryId} />
      <Field label={t("nameEn")} name="nameEn" required defaultValue={values?.nameEn} />
      <Field label={t("nameSi")} name="nameSi" lang="si" defaultValue={values?.nameSi ?? ""} />
      <Field label={t("nameTa")} name="nameTa" lang="ta" defaultValue={values?.nameTa ?? ""} />
      <Field label={t("price")} name="price" inputMode="decimal" required defaultValue={values ? toRupeeInput(values.priceCents) : ""} />
      <CheckField label={t("priceFrom")} name="priceFrom" defaultChecked={values?.priceFrom} />
      <Field label={t("deposit")} name="deposit" inputMode="decimal" defaultValue={values?.depositCents ? toRupeeInput(values.depositCents) : ""} />
      <Field label={t("duration")} name="durationMin" {...number} min={5} required defaultValue={values?.durationMin ?? 30} />
      <Field label={t("processing")} hint={t("processingHint")} name="processingMin" {...number} defaultValue={values?.processingMin ?? 0} />
      <Field label={t("finish")} name="finishMin" {...number} defaultValue={values?.finishMin ?? 0} />
      <Field label={t("buffer")} name="bufferMin" {...number} max={240} defaultValue={values?.bufferMin ?? 0} />
    </>
  );
}
