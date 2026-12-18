import { ChevronRight, Palette, ShieldCheck, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { requireWorkspace } from "@/domain/session";
import { LanguageSwitcher } from "@/ui/language-switcher";
import { SignOutButton } from "@/ui/sign-out-button";

export default async function MorePage() {
  await requireWorkspace();
  const t = await getTranslations();
  const links: { href: string; label: string; icon: LucideIcon }[] = [
    { href: "/more/appearance", label: t("more.appearance"), icon: Palette },
    { href: "/more/security", label: t("more.security"), icon: ShieldCheck },
  ];
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">{t("nav.more")}</h1>
      <ul className="divide-y rounded-xl border bg-card">
        {links.map(({ href, label, icon: Icon }) => (
          <li key={href}>
            <Link href={href} className="flex min-h-14 items-center gap-3 px-4">
              <Icon className="size-5" aria-hidden />
              <span className="flex-1">{label}</span>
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
