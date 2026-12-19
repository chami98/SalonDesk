import { getLocale, getTranslations } from "next-intl/server";
import { expenseAction, removeExpenseAction, topUpAction } from "@/app/_actions/money";
import { formatLkr } from "@/domain/money";
import { expenseBook } from "@/domain/money-book";
import { can } from "@/domain/permissions";
import { requireWorkspace } from "@/domain/session";
import { colomboDate } from "@/lib/time";
import { CheckField, Field, PageTitle, Section, SelectField } from "@/ui/fields";
import { ActionButton, ActionForm } from "@/ui/form";
import { formatDate } from "@/lib/format";

export default async function ExpensesPage() {
  const workspace = await requireWorkspace("expenses.add");
  const t = await getTranslations();
  const locale = await getLocale();
  const month = colomboDate().slice(0, 7);
  const data = await expenseBook(workspace, month);
  const branches = data.branches.map((b) => ({ value: b.id, label: b.name }));
  const from = (["drawer", "petty", "bank"] as const).map((v) => ({ value: v, label: t(`money.from.${v}`) }));
  const categories = ["rent", "bills", "stock", "supplies", "transport", "marketing", "other"].map((c) => t(`money.category.${c}`));

  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{t("more.expenses")}</PageTitle>
      <Section title={t("money.newExpense")}>
        <ActionForm action={expenseAction} submit={t("common.add")} resetOnSuccess>
          <SelectField label={t("week.branch")} name="branchId" options={branches} />
          <SelectField label={t("money.categoryLabel")} name="category" options={categories.map((c) => ({ value: c, label: c }))} />
          <Field label={t("bill.amount")} name="amount" inputMode="decimal" required />
          <SelectField label={t("money.paidFrom")} name="paidFrom" options={from} />
          <Field label={t("booking.date")} name="date" type="date" defaultValue={colomboDate()} required />
          <Field label={t("staff.note")} name="note" maxLength={200} />
        </ActionForm>
      </Section>

      <Section title={t("money.petty")}>
        {data.branches.map((b) => <p key={b.id}>{b.name}: <strong>{formatLkr(b.petty)}</strong></p>)}
        <ActionForm action={topUpAction} submit={t("money.topUp")} resetOnSuccess>
          <SelectField label={t("week.branch")} name="branchId" options={branches} />
          <Field label={t("bill.amount")} name="amount" inputMode="decimal" required />
          <CheckField label={t("money.fromDrawer")} name="fromDrawer" />
        </ActionForm>
      </Section>

      <Section title={t("money.thisMonth")}>
        {data.expenses.length === 0 && <p>{t("money.noExpenses")}</p>}
        <ul className="divide-y">
          {data.expenses.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-2 py-1">
              <span>{formatDate(e.date, locale)} · {e.category} · {formatLkr(e.amountCents)}{e.note && ` · ${e.note}`}</span>
              {can(workspace.role, "money.manage") && (
                <ActionButton variant="ghost" confirm={t("common.confirmRemove")} action={removeExpenseAction.bind(null, e.id)}>{t("common.remove")}</ActionButton>
              )}
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
