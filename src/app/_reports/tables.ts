import "server-only";
import { getTranslations } from "next-intl/server";
import { formatLkr } from "@/domain/money";
import type { Figures } from "@/domain/reports";

export type Table = { key: string; title: string; head: string[]; rows: (string | number)[][] };

/** One description of the report, used by the screen, the CSV and the PDF. */
export async function reportTables(f: Figures, plain = false): Promise<Table[]> {
  const t = await getTranslations();
  // Plain numbers in CSV, so a spreadsheet can add them up.
  const money = (c: number) => (plain ? (c / 100).toFixed(2) : formatLkr(BigInt(c)));
  const what = t("reports.what");
  const count = t("reports.count");
  const amount = t("reports.amount");
  const method = (m: string) => (m === "QR" ? "LankaQR" : t(`receipt.${m.toLowerCase()}`));
  const ranked = (rows: { key: string | number; count: number; cents: number }[], label: (k: string) => string) =>
    rows.map((x) => [label(String(x.key)), x.count, money(x.cents)]);
  return [
    {
      key: "sales",
      title: t("reports.sales"),
      head: [what, amount],
      rows: [
        [t("reports.bills"), f.bills],
        [t("reports.gross"), money(f.gross)],
        [t("receipt.discount"), money(f.discounts)],
        [t("receipt.tax"), money(f.tax)],
        [t("receipt.tip"), money(f.tips)],
        [t("reports.collected"), money(f.collected)],
        [t("reports.refunded"), money(f.refunded)],
        [t("reports.net"), money(f.net)],
        [t("reports.outstanding"), money(f.outstanding)],
        [t("reports.voided"), f.voided],
      ],
    },
    { key: "methods", title: t("reports.methods"), head: [what, count, amount], rows: ranked(f.methods, method) },
    { key: "items", title: t("reports.items"), head: [what, count, amount], rows: ranked(f.items, (k) => k) },
    { key: "staff", title: t("reports.staff"), head: [what, count, amount], rows: ranked(f.staff, (k) => k) },
    {
      key: "bookings",
      title: t("reports.bookings"),
      head: [what, count],
      rows: [...f.bookings.map((x) => [t(`status.${x.key}`), x.count]), ...(f.online ? [[t("reports.online"), f.online]] : [])],
    },
    { key: "days", title: t("reports.days"), head: [what, count, amount], rows: ranked(f.days, (k) => t(`week.d${k}`)) },
    { key: "hours", title: t("reports.hours"), head: [what, count, amount], rows: ranked(f.hours, (k) => `${k.padStart(2, "0")}:00`) },
    {
      key: "customers",
      title: t("reports.customers"),
      head: [what, count, amount],
      rows: [[t("reports.newCustomers"), f.newCustomers, ""], ...ranked(f.topCustomers, (k) => k)],
    },
  ];
}
