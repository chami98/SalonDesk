import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { saveStaffAction } from "@/app/_actions/setup";
import { db } from "@/db";
import { DISPLAY_LOCALES } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Avatar } from "@/ui/avatar";
import { cardClass } from "@/ui/card";
import type { Actor } from "@/domain/permissions";
import { WEEKDAYS } from "@/domain/schedule";
import { listStaff } from "@/domain/staff";
import { Badge, Disclosure } from "@/ui/fields";
import { ActionForm } from "@/ui/form";
import { StaffFields } from "./staff-fields";

export async function StaffPanel({ actor }: { actor: Actor }) {
  const t = await getTranslations();
  const locale = await getLocale();
  const staff = await listStaff(actor);
  const { branches, titles } = await db.forContext(actor.ctx, async (tx) => ({
    branches: await tx.branch.findMany({ where: { active: true }, orderBy: { createdAt: "asc" } }),
    titles: await tx.jobTitle.findMany({ orderBy: { name: "asc" } }),
  }));
  return (
    <div className="flex flex-col gap-4">
      <ul className="grid gap-3 sm:grid-cols-2">
        {staff.map((s) => {
          const days = new Set(s.branches.flatMap((b) => b.days.map((d) => d.weekday)));
          const where = branches.filter((b) => s.branches.some((x) => x.branchId === b.id)).map((b) => b.name);
          return (
            <li key={s.id}>
              <Link href={`/more/staff/${s.id}`} className={cn(cardClass, "flex h-full flex-col gap-3 p-4 transition-colors hover:border-primary/40")}>
                <span className="flex items-center gap-3">
                  <Avatar name={s.name} className="size-12" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-medium">{s.name}</span>
                    <span className="text-sm text-muted-foreground">{s.jobTitle?.name ?? t(`roles.${s.role}`)}</span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                </span>
                <span className="flex flex-wrap gap-1">
                  {!s.active && <Badge>{t("common.inactive")}</Badge>}
                  {s.invitedAt && !s.membershipId && <Badge tone="warning">{t("staff.invited")}</Badge>}
                  {WEEKDAYS.filter((w) => days.has(w)).map((w) => <Badge key={w} tone="accent">{new Intl.DateTimeFormat(DISPLAY_LOCALES[locale] ?? locale, { weekday: "short", timeZone: "UTC" }).format(Date.UTC(2024, 0, w === 0 ? 7 : w))}</Badge>)}
                </span>
                {where.length > 0 && <span className="text-sm text-muted-foreground">{where.join(", ")}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
      <Disclosure summary={t("staff.add")}>
        <ActionForm action={saveStaffAction.bind(null, null)} submit={t("staff.add")} resetOnSuccess>
          <StaffFields actorRole={actor.role} branches={branches} titles={titles} />
        </ActionForm>
      </Disclosure>
    </div>
  );
}
