import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { formatDate, formatPhone } from "@/lib/format";
import { getEvent } from "@/domain/events";
import { formatLkr } from "@/domain/money";
import { requireWorkspace } from "@/domain/session";
import { fromMinutes } from "@/lib/time";
import { Button } from "@/ui/button";
import { PrintButton } from "./print-button";

const lkr = (c: number | bigint) => formatLkr(BigInt(c));

export default async function PrintPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ doc?: string }> }) {
  const workspace = await requireWorkspace("events.manage");
  const { id } = await params;
  const e = await getEvent(workspace, id);
  if (!e) notFound();
  const agreement = (await searchParams).doc === "agreement";
  const t = await getTranslations();
  const locale = await getLocale();
  // Stored as plain calendar days.
  const day = (d: Date) => formatDate(d.toISOString().slice(0, 10), locale);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2 print:hidden">
        <Button asChild variant="outline"><Link href={`/events/${id}`}>{t("events.back")}</Link></Button>
        <PrintButton label={t("qr.print")} />
      </div>
      <article className="flex flex-col gap-3 rounded-xl border bg-white p-4 text-sm text-black print:border-0 print:p-0">
        <header>
          <p className="text-xl font-bold">{e.salon.name}</p>
          <p>{[e.branch.name, e.branch.address, e.branch.phone ?? e.salon.phone].filter(Boolean).join(" · ")}</p>
        </header>
        <h1 className="text-lg font-semibold">{t(agreement ? "events.agreement" : "events.quotation")}</h1>
        <p>{formatDate(new Date(), locale)}</p>
        <p>
          {e.customer.name} · {formatPhone(e.customer.phone ?? "")}<br />
          {t(`events.kind.${e.kind}`)} · {day(e.date)}{e.venue && ` · ${e.venue}`}
        </p>
        <table className="w-full">
          <tbody>
            {e.lines.map((l) => (
              <tr key={l.id} className="border-b align-top">
                <td className="py-1 pr-2">
                  {l.person} · {l.description}{l.qty > 1 && ` × ${l.qty}`}
                  <br />
                  <span className="text-neutral-600">{day(l.date)}{l.startMin !== null && ` ${fromMinutes(l.startMin)}`}{l.atVenue && ` · ${t("events.atVenue")}`}</span>
                </td>
                <td className="py-1 text-right whitespace-nowrap">{lkr(l.qty * Number(l.unitCents))}</td>
              </tr>
            ))}
            {e.totals.travel > 0 && <tr className="border-b"><td className="py-1">{t("events.travel")}</td><td className="text-right">{lkr(e.totals.travel)}</td></tr>}
            {e.totals.discount > 0 && <tr className="border-b"><td className="py-1">{t("receipt.discount")}</td><td className="text-right">-{lkr(e.totals.discount)}</td></tr>}
            <tr className="font-bold"><td className="py-1">{t("receipt.total")}</td><td className="text-right">{lkr(e.totals.total)}</td></tr>
          </tbody>
        </table>
        {e.payments.length > 0 && (
          <section>
            <h2 className="font-semibold">{t("events.schedule")}</h2>
            <ul>
              {e.payments.map((p) => (
                <li key={p.id}>{p.label}: {lkr(p.amountCents)} · {p.paidDate ? `${t("receipt.paid")} ${day(p.paidDate)}` : t("events.due", { date: day(p.dueDate) })}</li>
              ))}
            </ul>
          </section>
        )}
        <section>
          <h2 className="font-semibold">{t("events.terms")}</h2>
          <p className="whitespace-pre-line">{e.terms}</p>
        </section>
        {agreement && (
          <div className="mt-10 grid grid-cols-2 gap-8">
            <p className="border-t border-black pt-1">{t("events.signCustomer")}</p>
            <p className="border-t border-black pt-1">{t("events.signSalon")}</p>
          </div>
        )}
      </article>
    </div>
  );
}
