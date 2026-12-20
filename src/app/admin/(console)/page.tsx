import { Banknote, CalendarClock, CircleCheck, LifeBuoy, Store, Trash2 } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { requireAdmin } from "@/domain/session";
import { colomboDate } from "@/lib/time";
import { loadAdmin } from "@/ui/admin/data";
import { PageHead, SalonRow, Stat } from "@/ui/admin/parts";
import { cardClass } from "@/ui/card";
import { EmptyState } from "@/ui/empty-state";

export default async function AdminOverview() {
  await requireAdmin();
  const t = await getTranslations("admin");
  const { salons, payments, plans, tickets } = await loadAdmin();
  const count = (state: string) => salons.filter((s) => s.state === state).length;
  const month = colomboDate().slice(0, 7);
  const planName = (id: string | null) => plans.find((p) => p.id === id)?.name ?? t("trial");

  const todo = [
    { n: payments.length, label: t("todo.payments"), href: "/admin/payments", icon: Banknote },
    { n: tickets.filter((k) => !k.reply).length, label: t("todo.tickets"), href: "/admin/support", icon: LifeBuoy },
    { n: salons.filter((s) => s.delete_requested).length, label: t("todo.deletions"), href: "/admin/salons?show=deletion", icon: Trash2 },
    { n: salons.filter((s) => s.endingSoon).length, label: t("todo.ending"), href: "/admin/salons?show=ending", icon: CalendarClock },
  ].filter((x) => x.n > 0);

  return (
    <>
      <PageHead title={t("overview")} />
      <ul className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Stat label={t("allSalons")} value={salons.length} href="/admin/salons" note={t("newThisMonth", { n: salons.filter((s) => colomboDate(s.created_at).startsWith(month)).length })} />
        <Stat label={t("state.active")} value={count("active")} href="/admin/salons?show=active" />
        <Stat label={t("state.trial")} value={count("trial")} href="/admin/salons?show=trial" />
        <Stat label={t("state.expired")} value={count("expired")} href="/admin/salons?show=expired" />
      </ul>

      <section aria-labelledby="todo" className="flex flex-col gap-2">
        <h2 id="todo" className="text-lg font-semibold">{t("attention")}</h2>
        {todo.length === 0 ? (
          <EmptyState icon={CircleCheck} title={t("allClear")} body={t("allClearBody")} />
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {todo.map(({ n, label, href, icon: Icon }) => (
              <li key={href}>
                <Link href={href} className={`${cardClass} flex min-h-16 items-center gap-3 px-4 py-3 transition-colors hover:border-primary/40`}>
                  <Icon aria-hidden className="size-5 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1">{label}</span>
                  <span className="text-2xl font-semibold tabular-nums">{n}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="newest" className="flex flex-col gap-2">
        <h2 id="newest" className="text-lg font-semibold">{t("newest")}</h2>
        {salons.length === 0 ? (
          <EmptyState icon={Store} title={t("noSalons")} body={t("noSalonsBody")} />
        ) : (
          <ul className={`${cardClass} divide-y overflow-hidden`}>
            {salons.slice(0, 5).map((s) => <SalonRow key={s.id} salon={s} plan={planName(s.plan)} />)}
          </ul>
        )}
      </section>
    </>
  );
}
