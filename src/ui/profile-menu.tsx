"use client";

import { CalendarClock, Compass, LogOut, Palette, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { DropdownMenu } from "radix-ui";
import { Avatar } from "./avatar";
import { signOut } from "./sign-out-button";

const item = "flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-3 outline-none data-[highlighted]:bg-accent";

export function ProfileMenu({ name }: { name: string }) {
  const t = useTranslations();
  const links = [
    { href: "/more/schedule", label: t("more.schedule"), icon: CalendarClock },
    { href: "/more/appearance", label: t("more.appearance"), icon: Palette },
    { href: "/more/security", label: t("more.security"), icon: ShieldCheck },
    { href: "/today?tour=1", label: t("more.tour"), icon: Compass },
  ];
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button type="button" aria-label={t("nav.account")} className="flex size-12 shrink-0 items-center justify-center rounded-full">
          <Avatar name={name} />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={4} className="z-50 min-w-56 rounded-xl border bg-card p-1 shadow-overlay">
          {name && <DropdownMenu.Label className="truncate px-3 py-2 text-sm text-muted-foreground">{name}</DropdownMenu.Label>}
          {links.map(({ href, label, icon: Icon }) => (
            <DropdownMenu.Item key={href} asChild>
              <Link href={href} className={item}><Icon className="size-5" aria-hidden />{label}</Link>
            </DropdownMenu.Item>
          ))}
          <DropdownMenu.Separator className="my-1 border-t" />
          <DropdownMenu.Item className={item} onSelect={() => void signOut()}>
            <LogOut className="size-5" aria-hidden />{t("auth.signOut")}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
