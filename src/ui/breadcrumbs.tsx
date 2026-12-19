"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { moreLinks } from "@/app/(app)/more/links";

/** Shows where a page under "More" or a customer profile sits, with a way back. */
export function Breadcrumbs() {
  const t = useTranslations();
  const path = usePathname();
  const link = moreLinks.find((l) => path === l.href || path.startsWith(`${l.href}/`));
  const crumbs: { href: string; label: string }[] = [];
  if (link) {
    crumbs.push({ href: "/more", label: t("nav.more") });
    if (path !== link.href) crumbs.push({ href: link.href, label: t(`more.${link.key}`) });
  } else if (path.startsWith("/customers/")) {
    crumbs.push({ href: "/customers", label: t("nav.customers") });
  }
  if (!crumbs.length) return null;
  return (
    <nav aria-label={t("nav.breadcrumb")} className="mb-1 print:hidden">
      <ol className="flex flex-wrap items-center gap-1 text-sm">
        {crumbs.map((c) => (
          <li key={c.href} className="flex items-center gap-1">
            <Link href={c.href} className="flex min-h-12 items-center px-1 text-muted-foreground hover:text-primary">{c.label}</Link>
            <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
          </li>
        ))}
      </ol>
    </nav>
  );
}
