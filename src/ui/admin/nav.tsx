"use client";

import { Banknote, LayoutDashboard, LifeBuoy, Store, Tags } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

const items = [
  { href: "/admin", key: "overview", icon: LayoutDashboard },
  { href: "/admin/salons", key: "salons", icon: Store },
  { href: "/admin/payments", key: "paymentsNav", icon: Banknote },
  { href: "/admin/support", key: "supportNav", icon: LifeBuoy },
  { href: "/admin/plans", key: "plansNav", icon: Tags },
] as const;

/** Bottom tab bar on phones, sidebar from the md breakpoint. A count means work is waiting. */
export function AdminNav({ counts }: { counts: Partial<Record<(typeof items)[number]["key"], number>> }) {
  const t = useTranslations("admin");
  const path = usePathname();
  return (
    <nav aria-label={t("menu")} className="fixed inset-x-0 bottom-0 z-20 border-t bg-card pb-[env(safe-area-inset-bottom)] md:static md:border-0 md:bg-transparent md:pb-0">
      <ul className="flex md:flex-col md:gap-1">
        {items.map(({ href, key, icon: Icon }) => {
          const active = href === "/admin" ? path === href : path.startsWith(href);
          const count = counts[key] ?? 0;
          return (
            <li key={href} className="min-w-0 flex-1 md:flex-none">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex min-h-16 flex-col items-center justify-center gap-1 px-0.5 text-xs leading-tight transition-colors md:min-h-12 md:flex-row md:justify-start md:gap-3 md:rounded-lg md:px-3 md:text-base md:hover:bg-accent",
                  active ? "font-semibold text-primary md:bg-primary/10" : "text-muted-foreground",
                )}
              >
                <Icon aria-hidden className="size-5 shrink-0" />
                <span className="max-w-full truncate">{t(key)}</span>
                {count > 0 && (
                  <span className="absolute top-1.5 left-1/2 ml-2 min-w-5 rounded-full bg-primary px-1.5 text-center text-xs font-semibold text-primary-foreground md:static md:ml-auto">
                    {count}<span className="sr-only"> {t("waiting")}</span>
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
