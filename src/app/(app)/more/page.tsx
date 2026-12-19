import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { can, type Permission } from "@/domain/permissions";
import { cn } from "@/lib/utils";
import { cardClass } from "@/ui/card";
import { requireWorkspace } from "@/domain/session";
import { PageTitle } from "@/ui/fields";
import { LanguageSwitcher } from "@/ui/language-switcher";
import { SignOutButton } from "@/ui/sign-out-button";
import { moreGroups, moreLinks } from "./links";

export default async function MorePage() {
  const { role } = await requireWorkspace();
  const t = await getTranslations();
  const allowed = (p?: Permission) => !p || can(role, p);
  return (
    <div data-wide className="flex flex-col gap-4">
      <PageTitle>{t("nav.more")}</PageTitle>
      <div className="grid gap-4 md:grid-cols-2 md:items-start">
        {moreGroups.map((group) => {
          const links = moreLinks.filter((l) => l.group === group && allowed(l.needs));
          if (!links.length) return null;
          return (
            <section key={group} aria-labelledby={`group-${group}`}>
              <h2 id={`group-${group}`} className="mb-1 px-1 text-sm font-medium text-muted-foreground">{t(`moreGroups.${group}`)}</h2>
              <ul className={cn(cardClass, "divide-y overflow-hidden")}>
                {links.map(({ href, key, icon: Icon }) => (
                  <li key={href}>
                    <Link href={href} className="flex min-h-14 items-center gap-3 px-4 transition-colors hover:bg-accent">
                      <Icon className="size-5 text-primary" aria-hidden />
                      <span className="flex-1">{t(`more.${key}`)}</span>
                      <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      <LanguageSwitcher />
      <SignOutButton />
    </div>
  );
}
