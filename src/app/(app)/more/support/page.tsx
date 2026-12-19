import { getLocale, getTranslations } from "next-intl/server";
import { ticketAction } from "@/app/_actions/support";
import { requireWorkspace } from "@/domain/session";
import { myTickets } from "@/domain/support";
import { Badge, Field, PageTitle, Section, TextArea } from "@/ui/fields";
import { ActionForm } from "@/ui/form";
import { formatDate } from "@/lib/format";

export default async function SupportPage() {
  const workspace = await requireWorkspace("reports.view");
  const t = await getTranslations();
  const locale = await getLocale();
  const tickets = await myTickets(workspace);
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{t("more.support")}</PageTitle>
      <Section title={t("support.ask")}>
        <ActionForm action={ticketAction} submit={t("support.send")} resetOnSuccess>
          <Field label={t("support.subject")} name="subject" required minLength={3} maxLength={100} />
          <TextArea label={t("support.message")} name="body" required maxLength={2000} />
        </ActionForm>
      </Section>
      {tickets.length > 0 && (
        <Section title={t("support.yours")}>
          <ul className="divide-y">
            {tickets.map((k) => (
              <li key={k.id} className="flex flex-col gap-1 py-2">
                <p className="flex justify-between gap-2">
                  <strong>{k.subject}</strong>
                  <Badge>{k.closedAt ? t("support.closed") : t("support.open")}</Badge>
                </p>
                <p className="text-sm text-muted-foreground">{formatDate(k.createdAt, locale)}</p>
                <p className="whitespace-pre-line">{k.body}</p>
                {k.reply && <p className="rounded-md bg-secondary p-2 whitespace-pre-line">{k.reply}</p>}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
