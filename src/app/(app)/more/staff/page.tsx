import { getTranslations } from "next-intl/server";
import { addTitle, removeTitle } from "@/app/_actions/setup";
import { db } from "@/db";
import { requireWorkspace } from "@/domain/session";
import { Disclosure, Field, PageTitle } from "@/ui/fields";
import { ActionButton, ActionForm } from "@/ui/form";
import { StaffPanel } from "@/ui/panels/staff";

export default async function Page() {
  const actor = await requireWorkspace("staff.manage");
  const t = await getTranslations();
  const titles = await db.forContext(actor.ctx, (tx) => tx.jobTitle.findMany({ orderBy: { name: "asc" } }));
  return (
    <div data-wide className="flex flex-col gap-4">
      <PageTitle>{t("more.staff")}</PageTitle>
      <StaffPanel actor={actor} />
      <Disclosure summary={t("staff.titles")}>
        <ul>
          {titles.map((j) => (
            <li key={j.id} className="flex items-center justify-between gap-2">
              <span>{j.name}</span>
              <ActionButton variant="ghost" confirm={t("common.confirmRemove")} action={removeTitle.bind(null, j.id)}>{t("common.remove")}</ActionButton>
            </li>
          ))}
        </ul>
        <ActionForm action={addTitle} submit={t("common.add")} resetOnSuccess>
          <Field label={t("staff.jobTitle")} name="name" required maxLength={40} />
        </ActionForm>
      </Disclosure>
    </div>
  );
}
