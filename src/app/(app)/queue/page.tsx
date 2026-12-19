import { Phone, Users } from "lucide-react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { joinAction, moveAction } from "@/app/_actions/queue";
import { queuePage } from "@/domain/queue";
import { requireWorkspace } from "@/domain/session";
import { colomboDate } from "@/lib/time";
import { AutoRefresh } from "@/ui/auto-refresh";
import { Button } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { Badge, Disclosure, Field, PageTitle, Section, SelectField } from "@/ui/fields";
import { ActionButton, ActionForm } from "@/ui/form";
import { formatDate } from "@/lib/format";

export default async function QueuePage({ searchParams }: { searchParams: Promise<{ branch?: string }> }) {
  const workspace = await requireWorkspace("queue.manage");
  const t = await getTranslations();
  const locale = await getLocale();
  const d = await queuePage(workspace, (await searchParams).branch);
  const active = d.queue.filter((e) => e.status === "serving" || e.status === "waiting");
  const gone = d.queue.filter((e) => e.status === "done" || e.status === "left");
  const fields = (
    <>
      <Field label={t("booking.customerName")} name="name" required maxLength={60} />
      <Field label={t("booking.phone")} name="phone" inputMode="tel" maxLength={20} />
      <SelectField label={t("common.service")} name="serviceId" options={[{ value: "", label: "—" }, ...d.services.map((s) => ({ value: s.id, label: s.nameEn }))]} />
      <SelectField label={t("queue.stylist")} name="staffId" options={[{ value: "", label: t("queue.anyone") }, ...d.staff.map((s) => ({ value: s.id, label: s.name }))]} />
    </>
  );
  const about = (e: (typeof d.queue)[number]) =>
    [d.services.find((s) => s.id === e.serviceId)?.nameEn, d.staff.find((s) => s.id === e.staffId)?.name].filter(Boolean).join(" · ");

  return (
    <div className="flex flex-col gap-4">
      <AutoRefresh seconds={30} />
      <PageTitle>{t("more.queue")}</PageTitle>
      {d.branches.length > 1 && (
        <nav className="flex flex-wrap gap-2" aria-label={t("week.branch")}>
          {d.branches.map((b) => (
            <Button key={b.id} asChild variant={b.id === d.branch.id ? "default" : "outline"}>
              <Link href={`/queue?branch=${b.id}`}>{b.name}</Link>
            </Button>
          ))}
        </nav>
      )}

      <Section title={t("queue.now")}>
        {active.length === 0 && <EmptyState icon={Users} title={t("queue.empty")} body={t("queue.emptyBody")} />}
        <ul className="divide-y">
          {active.map((e) => (
            <li key={e.id} className="flex flex-col gap-2 py-2">
              <p className="flex items-center justify-between gap-2">
                <span><strong>#{e.number}</strong> {e.name}<span className="block text-sm text-muted-foreground">{about(e)}</span></span>
                {e.status === "serving" && <Badge>{t("queue.serving")}</Badge>}
              </p>
              <div className="flex flex-wrap gap-2">
                {e.status === "waiting" ? (
                  <ActionButton variant="default" action={moveAction.bind(null, e.id, "serving")}>{t("queue.call")}</ActionButton>
                ) : (
                  <>
                    <ActionButton variant="default" action={moveAction.bind(null, e.id, "done")}>{t("queue.done")}</ActionButton>
                    <ActionButton action={moveAction.bind(null, e.id, "waiting")}>{t("queue.back")}</ActionButton>
                  </>
                )}
                <ActionButton variant="ghost" action={moveAction.bind(null, e.id, "left")}>{t("queue.left")}</ActionButton>
                {e.phone && <Button asChild variant="ghost" size="icon"><a href={`tel:${e.phone}`} aria-label={`${t("public.call")} ${e.name}`}><Phone aria-hidden /></a></Button>}
              </div>
            </li>
          ))}
        </ul>
        <ActionForm action={joinAction.bind(null, d.branch.id, "queue")} submit={t("queue.add")} resetOnSuccess>{fields}</ActionForm>
        <Button asChild variant="outline"><a href={`/tv/${d.tv}`} target="_blank" rel="noreferrer">{t("queue.tv")}</a></Button>
      </Section>

      {gone.length > 0 && (
        <Disclosure summary={t("queue.finished", { n: gone.length })}>
          <ul className="divide-y">
            {gone.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-2 py-1">
                <span>#{e.number} {e.name}</span>
                <ActionButton variant="ghost" action={moveAction.bind(null, e.id, "waiting")}>{t("queue.undo")}</ActionButton>
              </li>
            ))}
          </ul>
        </Disclosure>
      )}

      <Section title={t("queue.waitingList")}>
        <p className="text-sm text-muted-foreground">{t("queue.waitingHelp")}</p>
        <ul className="divide-y">
          {d.waiting.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                {e.name} · {formatDate(e.date, locale)}
                <span className="block text-sm text-muted-foreground">{about(e)}</span>
              </span>
              <span className="flex flex-wrap gap-2">
                {e.phone && <Button asChild variant="outline"><a href={`https://wa.me/${e.phone.slice(1)}`} target="_blank" rel="noreferrer">WhatsApp</a></Button>}
                {e.phone && <Button asChild variant="ghost" size="icon"><a href={`tel:${e.phone}`} aria-label={`${t("public.call")} ${e.name}`}><Phone aria-hidden /></a></Button>}
                <ActionButton action={moveAction.bind(null, e.id, "done")}>{t("queue.booked")}</ActionButton>
                <ActionButton variant="ghost" confirm={t("common.confirmRemove")} action={moveAction.bind(null, e.id, "left")}>{t("common.remove")}</ActionButton>
              </span>
            </li>
          ))}
        </ul>
        <Disclosure summary={t("queue.addWaiting")}>
          <ActionForm action={joinAction.bind(null, d.branch.id, "waiting")} submit={t("common.add")} resetOnSuccess>
            <Field label={t("booking.date")} name="date" type="date" min={colomboDate()} defaultValue={colomboDate()} required />
            {fields}
          </ActionForm>
        </Disclosure>
      </Section>
    </div>
  );
}
