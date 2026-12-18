import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { saveStaffAction } from "@/app/_actions/setup";
import { db } from "@/db";
import type { Actor } from "@/domain/permissions";
import { listStaff } from "@/domain/staff";
import { Badge, Disclosure } from "@/ui/fields";
import { ActionForm } from "@/ui/form";
import { StaffFields } from "./staff-fields";

export async function StaffPanel({ actor }: { actor: Actor }) {
  const t = await getTranslations();
  const staff = await listStaff(actor);
  const { branches, titles } = await db.forContext(actor.ctx, async (tx) => ({
    branches: await tx.branch.findMany({ where: { active: true }, orderBy: { createdAt: "asc" } }),
    titles: await tx.jobTitle.findMany({ orderBy: { name: "asc" } }),
  }));
  return (
    <div className="flex flex-col gap-4">
      <ul className="divide-y rounded-xl border bg-card">
        {staff.map((s) => (
          <li key={s.id}>
            <Link href={`/more/staff/${s.id}`} className="flex min-h-16 items-center gap-3 px-4 py-2">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{s.name}</span>
                <span className="text-sm text-muted-foreground">
                  {s.jobTitle?.name ?? t(`roles.${s.role}`)}
                  {!s.active && <> <Badge>{t("common.inactive")}</Badge></>}
                  {s.invitedAt && !s.membershipId && <> <Badge>{t("staff.invited")}</Badge></>}
                </span>
              </span>
              <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      <Disclosure summary={t("staff.add")}>
        <ActionForm action={saveStaffAction.bind(null, null)} submit={t("staff.add")} resetOnSuccess>
          <StaffFields actorRole={actor.role} branches={branches} titles={titles} />
        </ActionForm>
      </Disclosure>
    </div>
  );
}
