import { BarChart3, Download } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { reportTables } from "@/app/_reports/tables";
import { report } from "@/domain/reports";
import { requireWorkspace } from "@/domain/session";
import { parseRange, PRESETS } from "@/lib/range";
import { Button } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { Field, PageTitle, Section } from "@/ui/fields";

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ range?: string; from?: string; to?: string }> }) {
  const workspace = await requireWorkspace("reports.view");
  const t = await getTranslations();
  const range = parseRange(await searchParams);
  const figures = await report(workspace, range);
  const tables = await reportTables(figures);
  const query = new URLSearchParams({ range: range.preset, from: range.from, to: range.to }).toString();
  const nothing = !figures.bills && !figures.bookings.length && !figures.collected;

  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{t("more.reports")}</PageTitle>
      <nav aria-label={t("reports.period")} className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {PRESETS.map((p) => (
          <Button key={p} asChild variant={p === range.preset ? "default" : "outline"}>
            <Link href={`/reports?range=${p}`} aria-current={p === range.preset ? "page" : undefined}>{t(`reports.preset.${p}`)}</Link>
          </Button>
        ))}
      </nav>
      {range.preset === "custom" && (
        <form className="grid grid-cols-2 gap-2">
          <input type="hidden" name="range" value="custom" />
          <Field label={t("week.from")} name="from" type="date" defaultValue={range.from} required />
          <Field label={t("week.to")} name="to" type="date" defaultValue={range.to} required />
          <Button type="submit" className="col-span-2">{t("cash.show")}</Button>
        </form>
      )}
      <p className="text-sm text-muted-foreground">{range.from} – {range.to}</p>
      <div className="grid grid-cols-2 gap-2">
        <Button asChild variant="outline"><a href={`/api/reports/csv?${query}`} download><Download aria-hidden />CSV</a></Button>
        <Button asChild variant="outline"><a href={`/api/reports/pdf?${query}`} download><Download aria-hidden />PDF</a></Button>
      </div>
      {nothing ? (
        <EmptyState icon={BarChart3} title={t("reports.empty")} body={t("reports.emptyBody")} />
      ) : (
        tables.filter((x) => x.rows.length).map((table) => (
          <Section key={table.key} title={table.title}>
            <div className="overflow-x-auto">
              <table className="w-full text-sm" data-testid={`report-${table.key}`}>
                <thead>
                  <tr className="text-muted-foreground">
                    {table.head.map((h, i) => <th key={h} scope="col" className={`py-1 font-medium ${i ? "pl-2 text-right" : "text-left"}`}>{h}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {table.rows.map((row, r) => (
                    <tr key={r}>
                      {row.map((c, i) => i === 0
                        ? <th key={i} scope="row" className="py-1.5 text-left font-normal break-words">{c}</th>
                        : <td key={i} className="py-1.5 pl-2 text-right whitespace-nowrap tabular-nums">{c}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        ))
      )}
    </div>
  );
}
