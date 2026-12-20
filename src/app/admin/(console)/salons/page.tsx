import { Search, SearchX } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { AdminSalon } from "@/domain/admin";
import { requireAdmin } from "@/domain/session";
import { formatPhone } from "@/lib/format";
import { cn } from "@/lib/utils";
import { loadAdmin } from "@/ui/admin/data";
import { PageHead, SalonRow } from "@/ui/admin/parts";
import { Button } from "@/ui/button";
import { cardClass } from "@/ui/card";
import { EmptyState } from "@/ui/empty-state";
import { Input } from "@/ui/input";

const PAGE = 25;
const FILTERS = {
  all: () => true,
  active: (s: AdminSalon) => s.state === "active",
  trial: (s: AdminSalon) => s.state === "trial",
  expired: (s: AdminSalon) => s.state === "expired",
  ending: (s: AdminSalon) => s.endingSoon,
  deletion: (s: AdminSalon) => Boolean(s.delete_requested),
};
type Filter = keyof typeof FILTERS;

export default async function AdminSalons({ searchParams }: { searchParams: Promise<{ q?: string; show?: string; page?: string }> }) {
  await requireAdmin();
  const t = await getTranslations("admin");
  const { salons, plans } = await loadAdmin();
  const params = await searchParams;
  const q = (params.q ?? "").trim();
  const show: Filter = params.show && Object.hasOwn(FILTERS, params.show) ? (params.show as Filter) : "all";

  // Spaces are ignored, so a phone number matches however it is typed.
  const plain = (s: string) => s.toLowerCase().replace(/\s/g, "");
  const needle = plain(q);
  const searched = salons.filter((s) => !needle || [s.name, s.slug, s.owner_phone ?? "", formatPhone(s.owner_phone ?? "")].some((v) => plain(v).includes(needle)));
  const found = searched.filter(FILTERS[show]);
  const pages = Math.max(1, Math.ceil(found.length / PAGE));
  const page = Math.min(pages, Math.max(1, Math.trunc(Number(params.page)) || 1));
  const href = (next: { show?: Filter; page?: number }) => {
    const query = new URLSearchParams();
    if (q) query.set("q", q);
    const s = next.show ?? show;
    if (s !== "all") query.set("show", s);
    if (next.page && next.page > 1) query.set("page", String(next.page));
    return `/admin/salons${query.size ? `?${query}` : ""}`;
  };

  return (
    <>
      <PageHead title={t("salons")} hint={t("found", { n: found.length })} />
      <form role="search" className="flex gap-2">
        {show !== "all" && <input type="hidden" name="show" value={show} />}
        <Input name="q" type="search" defaultValue={q} aria-label={t("search")} placeholder={t("search")} />
        <Button type="submit" variant="outline"><Search aria-hidden /><span className="max-sm:sr-only">{t("searchButton")}</span></Button>
      </form>
      <nav aria-label={t("filters")}>
        <ul className="flex flex-wrap gap-2">
          {(Object.keys(FILTERS) as Filter[]).map((f) => (
            <li key={f}>
              <Link href={href({ show: f })} aria-current={f === show ? "true" : undefined}
                className={cn("flex min-h-12 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors", f === show ? "border-primary bg-primary/10 text-primary" : "bg-card text-muted-foreground hover:text-foreground")}>
                {t(`filter.${f}`)}
                <span className="tabular-nums">{searched.filter(FILTERS[f]).length}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {found.length === 0 ? (
        <EmptyState icon={SearchX} title={t("noMatch")} body={t("noMatchBody")} action={{ href: "/admin/salons", label: t("clear") }} />
      ) : (
        <div className={cn(cardClass, "overflow-hidden")}>
          <p aria-hidden className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)] gap-x-3 border-b px-4 py-2 text-xs font-medium tracking-wide text-muted-foreground uppercase lg:grid">
            <span>{t("column.salon")}</span><span>{t("column.status")}</span><span>{t("plan")}</span><span>{t("column.until")}</span>
          </p>
          <ul className="divide-y">
            {found.slice((page - 1) * PAGE, page * PAGE).map((s) => (
              <SalonRow key={s.id} salon={s} plan={plans.find((p) => p.id === s.plan)?.name ?? "—"} />
            ))}
          </ul>
        </div>
      )}
      {pages > 1 && (
        <nav aria-label={t("pages")} className="flex items-center justify-between gap-2">
          {page > 1 ? <Button asChild variant="outline"><Link href={href({ page: page - 1 })}>{t("previous")}</Link></Button> : <span />}
          <p className="text-sm text-muted-foreground">{t("pageOf", { page, pages })}</p>
          {page < pages ? <Button asChild variant="outline"><Link href={href({ page: page + 1 })}>{t("next")}</Link></Button> : <span />}
        </nav>
      )}
    </>
  );
}
