import { getTranslations } from "next-intl/server";
import type { State } from "@/app/_actions/run";
import { Field } from "@/ui/fields";
import { ActionForm } from "@/ui/form";

type Values = { name: string; city: string | null; address: string | null; phone: string | null; mapUrl: string | null };

export async function BranchForm({
  action,
  values,
  submit,
  next,
}: {
  action: (s: State, f: FormData) => Promise<State>;
  values?: Values;
  submit: string;
  next?: string;
}) {
  const t = await getTranslations("branch");
  return (
    <ActionForm action={action} submit={submit} resetOnSuccess={!values} next={next}>
      <Field label={t("name")} name="name" required maxLength={80} defaultValue={values?.name} />
      <Field label={t("city")} name="city" maxLength={80} defaultValue={values?.city ?? ""} />
      <Field label={t("address")} name="address" maxLength={200} defaultValue={values?.address ?? ""} />
      <Field label={t("phone")} name="phone" inputMode="tel" defaultValue={values?.phone ?? ""} />
      <Field label={t("mapUrl")} name="mapUrl" type="url" placeholder="https://maps.google.com/…" defaultValue={values?.mapUrl ?? ""} />
    </ActionForm>
  );
}
