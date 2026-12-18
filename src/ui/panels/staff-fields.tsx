import { getTranslations } from "next-intl/server";
import type { Role } from "@/generated/prisma/enums";
import { CheckField, Field, SelectField } from "@/ui/fields";

type Values = {
  name: string; phone: string | null; email: string | null; role: Role; jobTitleId: string | null;
  bookable: boolean; membershipId: string | null; branches: { branchId: string }[];
};

export async function StaffFields({
  values,
  actorRole,
  branches,
  titles,
}: {
  values?: Values;
  actorRole: Role;
  branches: { id: string; name: string }[];
  titles: { id: string; name: string }[];
}) {
  const t = await getTranslations();
  const roles: Role[] =
    values?.role === "OWNER" ? ["OWNER"] : actorRole === "OWNER" ? ["STYLIST", "RECEPTIONIST", "MANAGER"] : ["STYLIST", "RECEPTIONIST"];
  const contact = values?.phone ?? values?.email ?? "";
  return (
    <>
      <Field label={t("staff.name")} name="name" required maxLength={80} defaultValue={values?.name} />
      {values?.membershipId ? (
        <input type="hidden" name="contact" value={contact} />
      ) : (
        <Field label={t("auth.identifier")} hint={t("staff.contactHint")} name="contact" defaultValue={contact} />
      )}
      <SelectField label={t("staff.role")} name="role" defaultValue={values?.role} options={roles.map((r) => ({ value: r, label: t(`roles.${r}`) }))} />
      <SelectField
        label={t("staff.jobTitle")}
        name="jobTitleId"
        defaultValue={values?.jobTitleId ?? ""}
        options={[{ value: "", label: "—" }, ...titles.map((j) => ({ value: j.id, label: j.name }))]}
      />
      <CheckField label={t("staff.bookable")} name="bookable" defaultChecked={values?.bookable ?? true} />
      <fieldset>
        <legend className="text-sm font-medium">{t("staff.branches")}</legend>
        {branches.map((b, i) => (
          <CheckField
            key={b.id}
            label={b.name}
            name="branchIds"
            value={b.id}
            defaultChecked={values ? values.branches.some((x) => x.branchId === b.id) : i === 0}
          />
        ))}
      </fieldset>
    </>
  );
}
