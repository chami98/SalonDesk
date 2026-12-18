"use client";

import { CalendarDays, House, Menu, ReceiptText, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { can, type Permission } from "@/domain/permissions";
import type { Role } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";

const items = [
  { href: "/today", key: "today", icon: House, needs: "today.view" },
  { href: "/calendar", key: "calendar", icon: CalendarDays, needs: "calendar.view" },
  { href: "/bill", key: "bill", icon: ReceiptText, needs: "bill.create" },
  { href: "/customers", key: "customers", icon: Users, needs: "customers.view" },
  { href: "/more", key: "more", icon: Menu, needs: null },
] as const satisfies readonly { needs: Permission | null; [k: string]: unknown }[];

/** Bottom tab bar on phones, sidebar from the md breakpoint. */
export function AppNav({ role }: { role: Role }) {
  const t = useTranslations("nav");
  const path = usePathname();
  return (
    <nav
      aria-label={t("main")}
      className="fixed inset-x-0 bottom-0 z-10 print:hidden border-t bg-card pb-[env(safe-area-inset-bottom)] md:static md:w-56 md:shrink-0 md:border-t-0 md:border-r md:p-3"
    >
      <ul className="flex md:flex-col md:gap-1">
        {items
          .filter((i) => !i.needs || can(role, i.needs))
          .map(({ href, key, icon: Icon }) => {
            const active = path === href || path.startsWith(`${href}/`);
            return (
              <li key={href} className="min-w-0 flex-1 md:flex-none">
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-16 flex-col items-center justify-center gap-1 px-0.5 text-center text-xs leading-tight md:min-h-12 md:flex-row md:justify-start md:gap-3 md:rounded-md md:px-3 md:text-base",
                    active ? "font-semibold text-primary md:bg-secondary" : "text-muted-foreground",
                  )}
                >
                  <Icon className="size-5" aria-hidden />
                  <span className="max-w-full break-words">{t(key)}</span>
                </Link>
              </li>
            );
          })}
      </ul>
    </nav>
  );
}
