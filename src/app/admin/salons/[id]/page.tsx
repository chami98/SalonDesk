import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { grantAction } from "@/app/_actions/admin";
import { salonDetail } from "@/domain/admin";
import { requireAdmin } from "@/domain/session";
import { colomboDate } from "@/lib/time";
import { Field, Section, SelectField } from "@/ui/fields";
import { ActionForm } from "@/ui/form";

export const metadata = { robots: { index: false } };

export default async function AdminSalonPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  const d = await salonDetail(admin, (await params).id);
  if (!d) notFound();
  const t = await getTranslations();
  const facts: [string, string][] = [
    [t("admin.since"), colomboDate(d.salon.created_at)],
    [t("admin.owner"), d.salon.owner_phone ?? "—"],
    [t("admin.plan"), `${d.current.planId} · ${d.current.state} · ${d.current.until}`],
    [t("admin.branches"), String(d.branches)],
    [t("admin.staff"), String(d.staff)],
    [t("admin.billsMonth"), String(d.bills)],
    [t("admin.bookingsMonth"), String(d.bookings)],
    [t("admin.sms"), `${d.sms.used} / ${d.sms.cap}`],
  ];
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 p-4">
      <Link className="underline" href="/admin">{t("admin.title")}</Link>
      <h1 className="text-2xl font-semibold">{d.salon.name}</h1>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {facts.map(([label, value]) => (
          <div key={label} className="contents"><dt className="text-muted-foreground">{label}</dt><dd>{value}</dd></div>
        ))}
      </dl>
      <Section title={t("admin.grant")}>
        <ActionForm action={grantAction.bind(null, d.salon.id)} submit={t("common.save")}>
          <SelectField label={t("admin.plan")} name="planId" defaultValue={d.current.planId} options={d.plans.map((p) => ({ value: p.id, label: p.name }))} />
          <Field label={t("admin.paidUntil")} name="paidUntil" type="date" required defaultValue={d.current.until} />
          <Field label={t("admin.reason")} name="reason" required minLength={3} maxLength={200} />
        </ActionForm>
      </Section>
    </main>
  );
}
