import { ChevronLeft, ExternalLink, Phone } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { deleteSalonAction, grantAction } from "@/app/_actions/admin";
import { salonDetail } from "@/domain/admin";
import { requireAdmin } from "@/domain/session";
import { formatDate, formatPhone } from "@/lib/format";
import { loadAdmin } from "@/ui/admin/data";
import { PageHead, SalonBadges, Stat } from "@/ui/admin/parts";
import { PaymentItem, TicketItem } from "@/ui/admin/work";
import { Button } from "@/ui/button";
import { Field, Section, SelectField } from "@/ui/fields";
import { ActionButton, ActionForm } from "@/ui/form";

export default async function AdminSalonPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  const d = await salonDetail(admin, (await params).id);
  if (!d) notFound();
  const t = await getTranslations();
  const { salon, current } = d;
  const { payments, tickets } = await loadAdmin();
  const waiting = payments.filter((p) => p.tenant_id === salon.id);
  const open = tickets.filter((k) => k.tenant_id === salon.id);
  const planName = (id: string) => d.plans.find((p) => p.id === id)?.name ?? id;
  // An ended plan has no limits to compare against.
  const of = (used: number, max: number) => (current.state === "expired" ? String(used) : `${used} / ${max}`);

  return (
    <>
      <Link href="/admin/salons" className="-mb-2 inline-flex min-h-12 items-center gap-1 self-start text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft aria-hidden className="size-4" />{t("admin.salons")}
      </Link>
      <PageHead title={salon.name} hint={`/${salon.slug} · ${t("admin.since")} ${formatDate(salon.created_at)}`}>
        <SalonBadges salon={salon} />
      </PageHead>
      <div className="flex flex-wrap gap-2">
        {salon.owner_phone && (
          <Button asChild variant="outline"><a href={`tel:${salon.owner_phone}`}><Phone aria-hidden />{t("admin.owner")}: {formatPhone(salon.owner_phone)}</a></Button>
        )}
        <Button asChild variant="outline"><a href={`/${salon.slug}`} target="_blank" rel="noreferrer"><ExternalLink aria-hidden />{t("admin.publicPage")}</a></Button>
      </div>

      <ul className="grid grid-cols-2 gap-2 lg:grid-cols-3">
        <Stat label={t("admin.plan")} value={current.state === "trial" ? t("admin.trial") : planName(current.planId)}
          note={t(current.state === "expired" ? "admin.endedOn" : "admin.until", { date: formatDate(current.until) })} />
        <Stat label={t("admin.branches")} value={of(d.branches, current.maxBranches)} />
        <Stat label={t("admin.staff")} value={of(d.staff, current.maxStaff)} />
        <Stat label={t("admin.sms")} value={of(d.sms.used, d.sms.cap)} />
        <Stat label={t("admin.billsMonth")} value={d.bills} />
        <Stat label={t("admin.bookingsMonth")} value={d.bookings} />
      </ul>

      {waiting.length > 0 && (
        <section aria-labelledby="waiting" className="flex flex-col gap-2">
          <h2 id="waiting" className="text-lg font-semibold">{t("admin.payments")}</h2>
          <ul className="flex flex-col gap-2">{waiting.map((p) => <PaymentItem key={p.id} payment={p} plan={planName(p.plan)} />)}</ul>
        </section>
      )}
      {open.length > 0 && (
        <section aria-labelledby="open" className="flex flex-col gap-2">
          <h2 id="open" className="text-lg font-semibold">{t("support.title")}</h2>
          <ul className="flex flex-col gap-2">{open.map((k) => <TicketItem key={k.id} ticket={k} />)}</ul>
        </section>
      )}

      <Section title={t("admin.grant")}>
        <p className="text-sm text-muted-foreground">{t("admin.grantHint")}</p>
        <ActionForm action={grantAction.bind(null, salon.id)} submit={t("common.save")}>
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField label={t("admin.plan")} name="planId" defaultValue={current.planId} options={d.plans.map((p) => ({ value: p.id, label: p.name }))} />
            <Field label={t("admin.grantUntil")} name="paidUntil" type="date" required defaultValue={current.until} />
          </div>
          <Field label={t("admin.reason")} name="reason" required minLength={3} maxLength={200} />
        </ActionForm>
      </Section>

      {salon.delete_requested && (
        <section aria-labelledby="danger" className="flex flex-col items-start gap-3 rounded-xl border border-destructive p-4">
          <h2 id="danger" className="text-lg font-semibold">{t("admin.deleteTitle")}</h2>
          <p>{t("admin.deleteHint", { date: formatDate(salon.delete_requested) })}</p>
          <ActionButton variant="destructive" confirm={t("admin.confirmDelete")} action={deleteSalonAction.bind(null, salon.id)}>{t("admin.deleteButton")}</ActionButton>
        </section>
      )}
    </>
  );
}
