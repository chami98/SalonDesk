"use client";

import { AlertTriangle, Check, CloudOff, RefreshCw, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useStore } from "@/offline/store";

/** Branch choice, phone search and the always-visible sync status. */
export function AppHeader({ salonName, search }: { salonName: string; search: boolean }) {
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
    <header className="mb-3 flex flex-col gap-2 print:hidden">
      <div className="flex items-center gap-2">
        {data && data.branches.length > 1 ? (
          <select aria-label={t("week.branch")} value={branchId} onChange={(e) => setBranchId(e.target.value)} className="h-12 min-w-0 flex-1 rounded-md border border-input bg-background px-2">
            {data.branches.map((b) => <option key={b.id} value={b.id}>{salonName} · {b.name}</option>)}
          </select>
        ) : (
          <p className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{salonName}</p>
        )}
        <Link href="/attention" data-testid="sync-status" className={`flex min-h-12 items-center gap-1 text-sm ${status.tone}`}>
          <Icon className="size-4" aria-hidden />
          <span role="status">{status.text}</span>
        </Link>
      </div>
      {search && (
        <form
          role="search"
          className="relative"
          onSubmit={(e) => {
            e.preventDefault();
            router.push(`/customers?q=${encodeURIComponent(String(new FormData(e.currentTarget).get("q") ?? ""))}`);
          }}
        >
          <Search className="pointer-events-none absolute top-4 left-3 size-4 text-muted-foreground" aria-hidden />
          <input name="q" type="search" aria-label={t("customers.search")} placeholder={t("customers.search")} className="h-12 w-full rounded-md border border-input bg-background pr-3 pl-9" />
        </form>
      )}
    </header>
  );
}
