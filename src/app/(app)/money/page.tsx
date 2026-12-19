import { Download } from "lucide-react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { formatDate } from "@/lib/format";
import { finaliseAction } from "@/app/_actions/money";
import { formatLkr } from "@/domain/money";
import { monthInput, profitAndLoss, salarySheet } from "@/domain/money-book";
import { requireWorkspace } from "@/domain/session";
import { colomboDate } from "@/lib/time";
import { Button } from "@/ui/button";
import { Field, PageTitle, Section } from "@/ui/fields";
import { ActionButton } from "@/ui/form";

const lkr = (c: number) => formatLkr(BigInt(c));

export default async function MoneyPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const workspace = await requireWorkspace("money.manage");
  const t = await getTranslations();
  const asked = monthInput.safeParse((await searchParams).month);
  const month = asked.success ? asked.data : colomboDate().slice(0, 7);
  const pl = await profitAndLoss(workspace, month);
  const sheet = await salarySheet(workspace, month);
  const rows: [string, number, boolean?][] = [
    [t("money.sales"), pl.sales],
    [t("money.events"), pl.eventIncome],
    [t("money.prepaid"), pl.prepaid],
    [t("money.redeemed"), -pl.redeemed],
    [t("reports.refunded"), -pl.refunded],
    [t("money.income"), pl.income, true],
    [t("money.salaries"), -pl.salaries],
    ...pl.expenses.map(([category, amount]) => [category, -amount] as [string, number]),
    [t("money.profit"), pl.profit, true],
  ];
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{t("more.money")}</PageTitle>
      <form className="flex items-end gap-2">
        <div className="flex-1"><Field label={t("money.month")} name="month" type="month" defaultValue={month} /></div>
        <button className="h-12 rounded-md border px-4">{t("cash.show")}</button>
      </form>
      <Button asChild variant="outline"><Link href="/money/rules">{t("money.rules")}</Link></Button>

      <Section title={t("money.profitAndLoss")}>
        <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1" data-testid="profit">
          {rows.map(([label, value, strong]) => (
            <div key={label} className={`contents ${strong ? "font-bold" : ""}`}>
              <dt>{label}</dt>
              <dd className="text-right tabular-nums">{lkr(value)}</dd>
            </div>
          ))}
        </dl>
        <p className="text-sm text-muted-foreground">{t("money.note")}</p>
      </Section>

      <Section title={t("money.sheet")}>
        {sheet.lines.length === 0 && <p>{t("money.noPay")}</p>}
        <ul className="divide-y">
          {sheet.lines.map((l) => (
            <li key={l.staffId} className="py-2">
              <p className="flex justify-between gap-2 font-medium"><span>{l.name}</span><span>{lkr(l.net)}</span></p>
              <p className="text-sm text-muted-foreground">
                {t("money.basic")} {lkr(l.basic)} · {t("money.allowance")} {lkr(l.allowance)} · {t("money.commission")} {lkr(l.commission)}
                {" · "}{t("money.epfEmployee")} -{lkr(l.epfEmployee)} · {t("money.advances")} -{lkr(l.advances)}
                {" · "}{t("money.employer")} {lkr(l.epfEmployer + l.etfEmployer)}
              </p>
            </li>
          ))}
        </ul>
        {sheet.finalisedAt ? (
          <p role="status">{t("money.finalised", { date: formatDate(sheet.finalisedAt, await getLocale()) })}</p>
        ) : (
          sheet.lines.length > 0 && <ActionButton confirm={t("money.confirmFinalise")} action={finaliseAction.bind(null, month)}>{t("money.finalise")}</ActionButton>
        )}
        <Button asChild variant="outline"><a href={`/api/salaries?month=${month}`} download><Download aria-hidden />CSV</a></Button>
      </Section>
    </div>
  );
}
