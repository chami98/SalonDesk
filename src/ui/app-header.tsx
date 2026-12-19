"use client";

import { AlertTriangle, Check, CloudOff, RefreshCw, Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useStore } from "@/offline/store";
import { Input, Select } from "./input";
import { ProfileMenu } from "./profile-menu";

/** Branch choice, phone search and the always-visible sync status. */
export function AppHeader({ salonName, search, userName }: { salonName: string; search: boolean; userName: string }) {
  const path = usePathname();
  const t = useTranslations();
  const router = useRouter();
  const { data, branchId, setBranchId, pending, failed, online } = useStore();
  const status = failed.length
    ? { icon: AlertTriangle, text: t("sync.failed", { n: failed.length }), tone: "text-destructive" }
    : pending
      ? { icon: online ? RefreshCw : CloudOff, text: t("sync.waiting", { n: pending }), tone: "text-destructive" }
      : online
        ? { icon: Check, text: t("sync.saved"), tone: "text-muted-foreground" }
        : { icon: CloudOff, text: t("sync.offline"), tone: "text-destructive" };
  const Icon = status.icon;
  return (
    <header className="sticky top-0 z-10 -mx-4 mb-3 flex flex-wrap items-center gap-2 border-b bg-background/90 px-4 py-2 backdrop-blur print:hidden md:-mx-8 md:flex-nowrap md:px-8">
      {data && data.branches.length > 1 ? (
        <Select aria-label={t("week.branch")} value={branchId} onChange={(e) => setBranchId(e.target.value)} className="order-1 min-w-0 flex-1 md:w-64 md:flex-none">
          {data.branches.map((b) => <option key={b.id} value={b.id}>{salonName} · {b.name}</option>)}
        </Select>
      ) : (
        <p className="order-1 min-w-0 flex-1 truncate font-medium md:flex-none">{salonName}</p>
      )}
      {/* The customers page has its own search box. */}
      {search && path !== "/customers" ? (
        <form
          role="search"
          className="relative order-4 w-full md:order-2 md:w-auto md:flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            router.push(`/customers?q=${encodeURIComponent(String(new FormData(e.currentTarget).get("q") ?? ""))}`);
          }}
        >
          <Search className="pointer-events-none absolute top-4 left-3 size-4 text-muted-foreground" aria-hidden />
          <Input name="q" type="search" aria-label={t("customers.search")} placeholder={t("customers.search")} className="pl-9" />
        </form>
      ) : (
        <span className="hidden md:order-2 md:block md:flex-1" />
      )}
      <Link href="/attention" data-testid="sync-status" className={`order-2 flex min-h-12 items-center gap-1 text-sm md:order-3 ${status.tone}`}>
        <Icon className="size-4" aria-hidden />
        {/* On a phone the tick says "saved"; anything that needs attention is spelled out. */}
        <span role="status" className={status.icon === Check ? "max-sm:sr-only" : undefined}>{status.text}</span>
      </Link>
      <div className="order-3 md:order-4">
        <ProfileMenu name={userName} />
      </div>
    </header>
  );
}
