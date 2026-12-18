import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { can, type Permission } from "@/domain/permissions";
import { requireWorkspace } from "@/domain/session";
import { PageTitle } from "@/ui/fields";
import { LanguageSwitcher } from "@/ui/language-switcher";
import { SignOutButton } from "@/ui/sign-out-button";
import { moreLinks } from "./links";

export default async function MorePage() {
  const { role } = await requireWorkspace();
  const t = await getTranslations();
  const allowed = (p?: Permission) => !p || can(role, p);
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{t("nav.more")}</PageTitle>
      <ul className="divide-y rounded-xl border bg-card">
        {moreLinks.filter((l) => allowed(l.needs)).map(({ href, key, icon: Icon }) => (
          <li key={href}>
            <Link href={href} className="flex min-h-14 items-center gap-3 px-4">
              <Icon className="size-5" aria-hidden />
              <span className="flex-1">{t(`more.${key}`)}</span>
              <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      <LanguageSwitcher />
      <SignOutButton />
    </div>
  );
}
