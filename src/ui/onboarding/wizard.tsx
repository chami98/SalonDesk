import { BarChart3, CalendarDays, Check, CircleCheck, Globe, House, ReceiptText, Users, WifiOff } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { acceptInviteAction } from "@/app/actions";
import { brand } from "@/config/brand";
import { templateKeys } from "@/config/service-templates";
import { db } from "@/db";
import type { FlowStep } from "@/domain/first-run";
import { skippable } from "@/domain/first-run";
import type { Invite } from "@/domain/invites";
import type { Workspace } from "@/domain/membership";
import { can, type Permission } from "@/domain/permissions";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { cardClass } from "@/ui/card";
import { CheckField, Field } from "@/ui/fields";
import { WeekFields } from "@/ui/panels/week";
import { SignOutButton } from "@/ui/sign-out-button";
import { StepForm, StepHeading } from "./step-form";

type Props = {
  user: { name: string; email: string; phoneNumber?: string | null };
  workspace: Workspace | null;
  invites: Invite[];
  flow: readonly FlowStep[];
  step: FlowStep;
};

/** Phone and email sign-ups start with that as their name; it is not one. */
function personName(name: string): string {
  return /@|^\+?\d[\d\s-]*$/.test(name) ? "" : name.trim();
}

const features = [
  { key: "today", icon: House, needs: "today.view" },
  { key: "bookings", icon: CalendarDays, needs: "calendar.view" },
  { key: "billing", icon: ReceiptText, needs: "bill.create" },
  { key: "customers", icon: Users, needs: "customers.view" },
  { key: "page", icon: Globe, needs: "salon.manage" },
  { key: "reports", icon: BarChart3, needs: "reports.view" },
] as const satisfies readonly { key: string; icon: unknown; needs: Permission }[];

function IconList({ items }: { items: { key: string; icon: React.ElementType; title: string; body: string }[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {items.map(({ key, icon: Icon, title, body }) => (
        <li key={key} className={cn(cardClass, "flex gap-3 p-4")}>
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Icon className="size-5" aria-hidden />
          </span>
          <span>
            <span className="block font-semibold">{title}</span>
            <span className="block text-sm text-muted-foreground">{body}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

async function salonDetails(workspace: Workspace) {
  return db.forContext(workspace.ctx, async (tx) => ({
    tenant: await tx.tenant.findUniqueOrThrow({ where: { id: workspace.ctx.tenantId } }),
    branch: await tx.branch.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { hours: true } }),
    services: await tx.service.count({ where: { hidden: false } }),
  }));
}

export async function Wizard({ user, workspace, invites, flow, step }: Props) {
  const t = await getTranslations("onboarding");
  const tr = await getTranslations();
  const at = flow.indexOf(step);
  const details = workspace && (await salonDetails(workspace));
  const name = personName(user.name);
  const first = name.split(/\s+/)[0] ?? "";
  const form = { step, back: at > 0 && step !== "done", skip: skippable.includes(step) };

  return (
    <main className="glow flex min-h-dvh flex-col">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-4 sm:py-8">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-display text-xl font-semibold text-primary">{brand.name}</p>
          <SignOutButton />
        </header>

        <nav aria-label={t("progress")} className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">
            {t("stepOf", { n: at + 1, total: flow.length })} · {t(`names.${step}`)}
          </p>
          <div role="progressbar" aria-label={t("progress")} aria-valuemin={1} aria-valuemax={flow.length} aria-valuenow={at + 1} className="h-2 overflow-hidden rounded-full bg-secondary">
            <div className="h-full rounded-full bg-primary transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${((at + 1) / flow.length) * 100}%` }} />
          </div>
          <ol className="hidden justify-between gap-1 text-xs sm:flex">
            {flow.map((s, i) => (
              <li key={s} aria-current={i === at ? "step" : undefined} className={cn("flex items-center gap-1", i === at ? "font-semibold" : "text-muted-foreground")}>
                {i < at && <Check className="size-3 text-primary" aria-hidden />}
                {t(`names.${s}`)}
              </li>
            ))}
          </ol>
        </nav>

        <div key={step} className={cn(cardClass, "step-enter flex flex-col gap-4 p-4 sm:p-6")}>
          {step === "welcome" && (
            <>
              <StepHeading>{first ? t("welcomeName", { name: first }) : t("welcomeTitle", { brand: brand.name })}</StepHeading>
              <p className="text-muted-foreground">{workspace ? t("welcomeStaff", { salon: workspace.salonName }) : t("welcomeBody", { brand: brand.name })}</p>
              <IconList items={[
                { key: "bookings", icon: CalendarDays, title: t("benefits.bookings"), body: t("benefits.bookingsBody") },
                { key: "billing", icon: ReceiptText, title: t("benefits.billing"), body: t("benefits.billingBody") },
                { key: "offline", icon: WifiOff, title: t("benefits.offline"), body: t("benefits.offlineBody") },
                { key: "customers", icon: Users, title: t("benefits.customers"), body: t("benefits.customersBody") },
              ]} />
              {invites.map((i) => (
                <form key={i.staffId} action={acceptInviteAction.bind(null, i.staffId)} className="flex flex-col gap-2 rounded-xl border border-primary/40 p-4">
                  <p>{tr("welcome.invitedTo", { salon: i.salonName, role: tr(`roles.${i.role}`) })}</p>
                  <Button type="submit">{tr("welcome.join")}</Button>
                </form>
              ))}
              {invites.length > 0 && <p className="text-sm text-muted-foreground">{t("orOwn")}</p>}
              <StepForm {...form} submit={t("start")}>{null}</StepForm>
            </>
          )}

          {step === "profile" && (
            <>
              <StepHeading>{t("profileTitle")}</StepHeading>
              <p className="text-muted-foreground">{t("profileBody")}</p>
              <StepForm {...form} submit={t("continue")}>
                <Field label={tr("welcome.yourName")} name="yourName" autoComplete="name" maxLength={80} required defaultValue={name} />
                <dl className="rounded-lg bg-secondary px-3 py-2 text-sm">
                  <dt className="text-muted-foreground">{t("signedInWith")}</dt>
                  <dd className="break-all font-medium">{user.phoneNumber ?? user.email}</dd>
                </dl>
              </StepForm>
            </>
          )}

          {step === "salon" && (
            <>
              <StepHeading>{t("salonTitle")}</StepHeading>
              <p className="text-muted-foreground">{t("salonBody")}</p>
              <StepForm {...form} submit={t("continue")}>
                <Field label={tr("welcome.salonName")} name="salonName" maxLength={80} required defaultValue={details?.tenant.name} />
                <Field label={tr("welcome.branchName")} name="branchName" maxLength={80} required defaultValue={details?.branch.name} hint={t("branchHint")} />
                <Field label={t("phoneOptional")} name="phone" inputMode="tel" autoComplete="tel" defaultValue={details?.tenant.phone ?? ""} hint={t("phoneHint")} />
              </StepForm>
            </>
          )}

          {step === "hours" && details && (
            <>
              <StepHeading>{t("hoursTitle")}</StepHeading>
              <p className="text-muted-foreground">{t("hoursBody")}</p>
              <StepForm {...form} submit={t("continue")}>
                <WeekFields days={details.branch.hours.map((h) => ({ weekday: h.weekday, from: h.openMin, to: h.closeMin }))} />
              </StepForm>
            </>
          )}

          {step === "services" && details && (
            <>
              <StepHeading>{t("servicesTitle")}</StepHeading>
              <p className="text-muted-foreground">{t("servicesBody")}</p>
              <StepForm {...form} submit={t("continue")}>
                <fieldset className="grid grid-cols-2 gap-2">
                  <legend className="sr-only">{t("servicesTitle")}</legend>
                  {templateKeys.map((k) => (
                    <div key={k} className="rounded-lg border px-3 has-checked:border-primary has-checked:bg-primary/10">
                      <CheckField name="template" value={k} label={tr(`services.template_${k}`)} />
                    </div>
                  ))}
                </fieldset>
                {details.services > 0 && (
                  <p className="text-sm text-muted-foreground">{t("haveServices", { n: details.services })}</p>
                )}
              </StepForm>
            </>
          )}

          {step === "features" && (
            <>
              <StepHeading>{t("featuresTitle")}</StepHeading>
              <p className="text-muted-foreground">{t("featuresBody")}</p>
              <IconList items={features
                .filter((f) => workspace && can(workspace.role, f.needs))
                .map((f) => ({ key: f.key, icon: f.icon, title: t(`features.${f.key}`), body: t(`features.${f.key}Body`) }))} />
              <StepForm {...form} submit={t("continue")}>{null}</StepForm>
            </>
          )}

          {step === "done" && details && (
            <>
              <CircleCheck className="size-14 text-primary" aria-hidden />
              <StepHeading>{t("doneTitle")}</StepHeading>
              <p className="text-muted-foreground">
                {t("doneBody", { salon: details.tenant.name })}
              </p>
              {workspace.role === "OWNER" && (
                <p className="rounded-lg bg-secondary px-3 py-2 text-sm">
                  {details.services ? t("readyServices", { n: details.services }) : t("noServices")}
                </p>
              )}
              <p className="text-sm text-muted-foreground">{t("changeLater")}</p>
              <StepForm {...form} finish submit={t("toDashboard")}>{null}</StepForm>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
