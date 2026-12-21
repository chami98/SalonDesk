"use client";

import { AlertTriangle, Check, CloudOff, RefreshCw, Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useStore } from "@/offline/store";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import { Input, Select } from "./input";
import { ProfileMenu } from "./profile-menu";
import { SalonLogo } from "./salon-logo";

/** Branch choice, phone search and the always-visible sync status. */
export function AppHeader({ salonName, logoId, search, userName }: { salonName: string; logoId: string | null; search: boolean; userName: string }) {
  const path = usePathname();
  const t = useTranslations();
  const router = useRouter();
  const { data, branchId, setBranchId, pending, failed, online } = useStore();
  // Narrow screens keep search behind a button. Remembering the page it was opened on folds it on the next one.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const searching = openOn === path;
  // The customers page has its own search box.
  const searchable = search && path !== "/customers";
  const status = failed.length
    ? { icon: AlertTriangle, text: t("sync.failed", { n: failed.length }), tone: "text-destructive" }
    : pending
      ? { icon: online ? RefreshCw : CloudOff, text: t("sync.waiting", { n: pending }), tone: "text-destructive" }
      : online
        ? { icon: Check, text: t("sync.saved"), tone: "text-muted-foreground" }
        : { icon: CloudOff, text: t("sync.offline"), tone: "text-destructive" };
  const Icon = status.icon;
  return (
    <header className="sticky top-0 z-20 -mx-4 mb-3 flex flex-wrap items-center gap-2 border-b bg-background/90 px-4 py-2 backdrop-blur print:hidden md:-mx-8 md:px-8 lg:flex-nowrap">
      {/* The sidebar shows it from the md breakpoint up. */}
      {logoId && <SalonLogo id={logoId} className="order-1 md:hidden" />}
      {data && data.branches.length > 1 ? (
        <Select aria-label={t("week.branch")} value={branchId} onChange={(e) => setBranchId(e.target.value)} className="order-1 min-w-0 flex-1 lg:w-64 lg:flex-none">
          {data.branches.map((b) => <option key={b.id} value={b.id}>{b.name} · {salonName}</option>)}
        </Select>
      ) : (
        <p className="order-1 min-w-0 flex-1 truncate font-medium lg:flex-none">{salonName}</p>
      )}
      {searchable ? (
        <form
          id="header-search"
          role="search"
          className={cn("relative order-5 w-full lg:order-2 lg:block lg:w-auto lg:flex-1", !searching && "hidden")}
          onSubmit={(e) => {
            e.preventDefault();
            router.push(`/customers?q=${encodeURIComponent(String(new FormData(e.currentTarget).get("q") ?? ""))}`);
          }}
        >
          <Search className="pointer-events-none absolute top-4 left-3 size-4 text-muted-foreground" aria-hidden />
          <Input key={String(searching)} autoFocus={searching} name="q" type="search" aria-label={t("customers.search")} placeholder={t("customers.search")} className="pl-9" />
        </form>
      ) : (
        <span className="hidden lg:order-2 lg:block lg:flex-1" />
      )}
      {searchable && (
        <Button type="button" variant="ghost" size="icon" className="order-2 lg:hidden" aria-label={t("customers.search")} aria-expanded={searching} aria-controls="header-search"
          onClick={() => setOpenOn(searching ? null : path)}>
          {searching ? <X aria-hidden /> : <Search aria-hidden />}
        </Button>
      )}
      <Link href="/attention" data-testid="sync-status" data-tour="sync" className={`order-3 flex min-h-12 items-center gap-1 text-sm ${status.tone}`}>
        <Icon className="size-4" aria-hidden />
        {/* On a phone the tick says "saved"; anything that needs attention is spelled out. */}
        <span role="status" className={status.icon === Check ? "max-sm:sr-only" : undefined}>{status.text}</span>
      </Link>
      <div className="order-4" data-tour="account">
        <ProfileMenu name={userName} />
      </div>
    </header>
  );
}
