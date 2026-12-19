import { BarChart3, Download } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { reportTables } from "@/app/_reports/tables";
import { report } from "@/domain/reports";
import { requireWorkspace } from "@/domain/session";
import { parseRange, PRESETS } from "@/lib/range";
import { Button } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { Field, PageTitle, Section } from "@/ui/fields";
import { Segmented } from "@/ui/segmented";
import { DataTable } from "@/ui/table";
import { formatDate } from "@/lib/format";

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ range?: string; from?: string; to?: string }> }) {
  const workspace = await requireWorkspace("reports.view");
  const t = await getTranslations();
  const locale = await getLocale();
  const range = parseRange(await searchParams);
  const figures = await report(workspace, range);
  const tables = await reportTables(figures);
  const query = new URLSearchParams({ range: range.preset, from: range.from, to: range.to }).toString();
  // PDF export drives a browser, which serverless hosting does not have.
  const pdf = !process.env.VERCEL || Boolean(process.env.CHROMIUM_PATH);
  const nothing = !figures.bills && !figures.bookings.length && !figures.collected;

  return (
    <div data-wide className="flex flex-col gap-4">
      <PageTitle>{t("more.reports")}</PageTitle>
      <Segmented label={t("reports.period")} value={range.preset}
        options={PRESETS.map((p) => ({ value: p, label: t(`reports.preset.${p}`), href: `/reports?range=${p}` }))} />
      {range.preset === "custom" && (
        <form className="grid grid-cols-2 gap-2">
          <input type="hidden" name="range" value="custom" />
          <Field label={t("week.from")} name="from" type="date" defaultValue={range.from} required />
          <Field label={t("week.to")} name="to" type="date" defaultValue={range.to} required />
          <Button type="submit" className="col-span-2">{t("cash.show")}</Button>
        </form>
      )}
      <p className="text-sm text-muted-foreground">{formatDate(range.from, locale)} – {formatDate(range.to, locale)}</p>
      <div className="grid grid-cols-2 gap-2">
        <Button asChild variant="outline"><a href={`/api/reports/csv?${query}`} download><Download aria-hidden />CSV</a></Button>
        {pdf && <Button asChild variant="outline"><a href={`/api/reports/pdf?${query}`} download><Download aria-hidden />PDF</a></Button>}
      </div>
      {nothing ? (
        <EmptyState icon={BarChart3} title={t("reports.empty")} body={t("reports.emptyBody")} />
      ) : (
        tables.filter((x) => x.rows.length).map((table) => (
          <Section key={table.key} title={table.title}>
            <DataTable head={table.head} rows={table.rows} testId={`report-${table.key}`} />
          </Section>
        ))
      )}
    </div>
  );
}
