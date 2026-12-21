"use client";

import { CalendarDays, House, Menu, PanelLeftClose, PanelLeftOpen, ReceiptText, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { brand } from "@/config/brand";
import { can, type Permission } from "@/domain/permissions";
import type { Role } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";
import { SalonLogo } from "./salon-logo";

const items = [
  { href: "/today", key: "today", icon: House, needs: "today.view" },
  { href: "/calendar", key: "calendar", icon: CalendarDays, needs: "calendar.view" },
  { href: "/bill", key: "bill", icon: ReceiptText, needs: "bill.create" },
  { href: "/customers", key: "customers", icon: Users, needs: "customers.view" },
  { href: "/more", key: "more", icon: Menu, needs: null },
] as const satisfies readonly { needs: Permission | null; [k: string]: unknown }[];

const KEY = "nav-collapsed";
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
function setCollapsed(value: boolean) {
  localStorage.setItem(KEY, value ? "1" : "");
  listeners.forEach((l) => l());
}

/** Bottom tab bar on phones, a sidebar that can fold down to icons from the md breakpoint. */
export function AppNav({ role, salonName, logoId }: { role: Role; salonName: string; logoId: string | null }) {
  const t = useTranslations("nav");
  const path = usePathname();
  const collapsed = useSyncExternalStore(subscribe, () => localStorage.getItem(KEY) === "1", () => false);
  const Toggle = collapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <nav
      aria-label={t("main")}
      className={cn(
        "fixed inset-x-0 bottom-0 z-20 border-t bg-card pb-[env(safe-area-inset-bottom)] print:hidden md:sticky md:top-0 md:flex md:h-dvh md:shrink-0 md:flex-col md:border-t-0 md:border-r md:p-3 md:transition-[width] md:duration-200",
        collapsed ? "md:w-[4.5rem]" : "md:w-60",
      )}
    >
      {logoId ? (
        <p className={cn("hidden min-h-14 items-center gap-3 px-1 font-display text-lg leading-tight font-semibold md:flex", collapsed && "md:justify-center md:px-0")}>
          <SalonLogo id={logoId} className="size-12" />
          <span className={cn("min-w-0 break-words", collapsed && "md:sr-only")}>{salonName}</span>
        </p>
      ) : (
        <p className={cn("hidden min-h-12 items-center px-3 font-display text-xl font-semibold text-primary md:flex", collapsed && "md:justify-center md:px-0")}>
          {collapsed ? brand.name[0] : brand.name}
        </p>
      )}
      <ul className="flex md:mt-2 md:flex-col md:gap-1">
        {items
          .filter((i) => !i.needs || can(role, i.needs))
          .map(({ href, key, icon: Icon }) => {
            const active = path === href || path.startsWith(`${href}/`);
            return (
              <li key={href} className="min-w-0 flex-1 md:flex-none">
                <Link
                  href={href}
                  title={collapsed ? t(key) : undefined}
                  aria-current={active ? "page" : undefined}
                  data-tour={key}
                  className={cn(
                    "flex min-h-16 flex-col items-center justify-center gap-1 px-0.5 text-center text-xs leading-tight transition-colors md:min-h-12 md:flex-row md:justify-start md:gap-3 md:rounded-lg md:px-3 md:text-base md:hover:bg-accent",
                    active ? "font-semibold text-primary md:bg-primary/10" : "text-muted-foreground",
                    collapsed && "md:justify-center md:px-0",
                  )}
                >
                  <Icon className="size-5 shrink-0" aria-hidden />
                  <span className={cn("max-w-full break-words", collapsed && "md:sr-only")}>{t(key)}</span>
                </Link>
              </li>
            );
          })}
      </ul>
      <button
        type="button"
        onClick={() => setCollapsed(!collapsed)}
        aria-label={collapsed ? t("expand") : t("collapse")}
        className={cn("mt-auto hidden min-h-12 items-center gap-3 rounded-lg px-3 text-muted-foreground hover:bg-accent md:flex", collapsed && "md:justify-center md:px-0")}
      >
        <Toggle className="size-5" aria-hidden />
        {!collapsed && <span className="text-sm">{t("collapse")}</span>}
      </button>
    </nav>
  );
}
