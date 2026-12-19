import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { addBranch } from "@/app/_actions/setup";
import { db } from "@/db";
import { can } from "@/domain/permissions";
import { requireWorkspace } from "@/domain/session";
import { Badge, Disclosure, PageTitle } from "@/ui/fields";
import { BranchForm } from "@/ui/panels/branch";

export default async function Page() {
  const { ctx, role } = await requireWorkspace("branch.manage");
  const t = await getTranslations();
  const branches = await db.forContext(ctx, (tx) => tx.branch.findMany({ orderBy: { createdAt: "asc" } }));
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{t("more.branches")}</PageTitle>
      <ul className="divide-y rounded-xl border bg-card shadow-card">
        {branches.map((b) => (
          <li key={b.id}>
            <Link href={`/more/branches/${b.id}`} className="flex min-h-16 items-center gap-3 px-4">
              <span className="flex-1">
                <span className="font-medium">{b.name}</span> {!b.active && <Badge>{t("common.inactive")}</Badge>}
                <span className="block text-sm text-muted-foreground">{b.city}</span>
              </span>
              <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      {can(role, "salon.manage") && (
        <Disclosure summary={t("branch.add")}>
          <BranchForm action={addBranch} submit={t("branch.add")} />
        </Disclosure>
      )}
    </div>
  );
}
