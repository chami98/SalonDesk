import { Star } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { followUpAction, handledAction } from "@/app/_actions/feedback";
import { feedbackPage } from "@/domain/feedback";
import { can } from "@/domain/permissions";
import { requireWorkspace } from "@/domain/session";
import { EmptyState } from "@/ui/empty-state";
import { CheckField, Field, PageTitle, Section } from "@/ui/fields";
import { ActionButton, ActionForm } from "@/ui/form";
import { formatDate, formatPhone } from "@/lib/format";

export default async function FeedbackPage() {
  const workspace = await requireWorkspace("feedback.view");
  const t = await getTranslations();
  const locale = await getLocale();
  const d = await feedbackPage(workspace);
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{t("more.feedback")}</PageTitle>
      {d.average !== null && <p className="text-lg">{t("feedback.average", { average: d.average.toFixed(1), count: d.count })}</p>}
      {d.list.length === 0 && <EmptyState icon={Star} title={t("feedback.none")} body={t("feedback.noneBody")} />}
      <ul className="flex flex-col gap-2">
        {d.list.map((f) => (
          <li key={f.billId} className="flex flex-col gap-1 rounded-xl border bg-card shadow-card p-3">
            <p className="flex justify-between gap-2">
              <strong aria-label={t("feedback.stars", { n: f.rating })}>{"★".repeat(f.rating)}{"☆".repeat(5 - f.rating)}</strong>
              <span className="text-sm text-muted-foreground">{formatDate(f.createdAt, locale)} · {f.bill?.number}</span>
            </p>
            {f.comment && <p>{f.comment}</p>}
            {f.bill?.customer && (
              <p className="text-sm">
                {f.bill.customer.name}{" "}
                {f.bill.customer.phone && <a className="underline" href={`tel:${f.bill.customer.phone}`}>{formatPhone(f.bill.customer.phone)}</a>}
              </p>
            )}
            {!f.handledAt && (f.rating <= 3 || f.comment) && <ActionButton action={handledAction.bind(null, f.billId)}>{t("feedback.handled")}</ActionButton>}
          </li>
        ))}
      </ul>

      {can(workspace.role, "salon.manage") && (
        <Section title={t("feedback.followUps")}>
          <p className="text-sm text-muted-foreground">{t("feedback.costs")}</p>
          <ActionForm action={followUpAction} submit={t("common.save")}>
            <CheckField label={t("feedback.askRating")} name="askRating" defaultChecked={d.settings?.askRating} />
            <Field label={t("feedback.reviewUrl")} name="googleReviewUrl" type="url" placeholder="https://" defaultValue={d.settings?.googleReviewUrl ?? ""} />
            <Field label={t("feedback.rebookDays")} name="rebookAfterDays" type="number" min={0} max={365} defaultValue={d.settings?.rebookAfterDays ?? 0} hint={t("feedback.consentOnly")} />
            <CheckField label={t("feedback.birthday")} name="birthday" defaultChecked={d.settings?.birthday} />
            <CheckField label={t("feedback.summary")} name="dailySummary" defaultChecked={d.settings?.dailySummary} />
          </ActionForm>
        </Section>
      )}
    </div>
  );
}
