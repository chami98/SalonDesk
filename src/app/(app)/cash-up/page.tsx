import { getTranslations } from "next-intl/server";
import { cashUpAction } from "@/app/_actions/billing";
import { db } from "@/db";
import { cashTaken } from "@/domain/billing";
import { formatLkr, toRupeeInput } from "@/domain/money";
import { requireWorkspace } from "@/domain/session";
import { colomboDate } from "@/lib/time";
import { Field, PageTitle, Section } from "@/ui/fields";
import { ActionForm } from "@/ui/form";

export default async function CashUpPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const { ctx } = await requireWorkspace("bill.create");
  const t = await getTranslations();
  const { date: asked } = await searchParams;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(asked ?? "") ? asked! : colomboDate();
  const rows = await db.forContext(ctx, async (tx) => {
    const branches = await tx.branch.findMany({ where: { active: true }, orderBy: { createdAt: "asc" } });
    const out = [];
    for (const b of branches) {
      out.push({
        ...b,
        taken: await cashTaken(tx, b.id, date),
        session: await tx.cashSession.findUnique({ where: { branchId_businessDate: { branchId: b.id, businessDate: new Date(date) } } }),
      });
    }
    return out;
  });
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{t("cash.title")}</PageTitle>
      <form className="flex items-end gap-2">
        <div className="flex-1"><Field label={t("booking.date")} name="date" type="date" defaultValue={date} max={colomboDate()} /></div>
        <button className="h-12 rounded-md border px-4">{t("cash.show")}</button>
      </form>
      {rows.map((b) => (
        <Section key={`${b.id}-${date}`} title={b.name}>
          <p>{t("cash.taken")}: <strong>{formatLkr(b.taken)}</strong></p>
          {b.session && (
            <p role="status">
              {t("cash.result", { expected: formatLkr(b.session.expectedCents), counted: formatLkr(b.session.countedCents) })}{" "}
              <strong>
                {b.session.countedCents === b.session.expectedCents
                  ? t("cash.balanced")
                  : b.session.countedCents > b.session.expectedCents
                    ? t("cash.over", { amount: formatLkr(b.session.countedCents - b.session.expectedCents) })
                    : t("cash.short", { amount: formatLkr(b.session.expectedCents - b.session.countedCents) })}
              </strong>
            </p>
          )}
          <ActionForm action={cashUpAction.bind(null, b.id, date)} submit={t("cash.close")}>
            <Field label={t("cash.opening")} name="opening" inputMode="decimal" defaultValue={b.session ? toRupeeInput(b.session.openingCents) : "0"} />
            <Field label={t("cash.counted")} name="counted" inputMode="decimal" required defaultValue={b.session ? toRupeeInput(b.session.countedCents) : ""} />
            <Field label={t("staff.note")} name="note" defaultValue={b.session?.note ?? ""} />
          </ActionForm>
        </Section>
      ))}
    </div>
  );
}
