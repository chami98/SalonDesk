import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { saveHours, saveBranch } from "@/app/_actions/setup";
import { db } from "@/db";
import { steps, type Step } from "@/domain/onboarding";
import { requireWorkspace } from "@/domain/session";
import { Button } from "@/ui/button";
import { PageTitle } from "@/ui/fields";
import { ActionForm } from "@/ui/form";
import { BranchForm } from "@/ui/panels/branch";
import { QrPanel } from "@/ui/panels/qr";
import { SalonPanel } from "@/ui/panels/salon";
import { ServicesPanel } from "@/ui/panels/services";
import { StaffPanel } from "@/ui/panels/staff";
import { WeekFields } from "@/ui/panels/week";

export default async function SetupStep({ params }: { params: Promise<{ step: string }> }) {
  const workspace = await requireWorkspace("salon.manage");
  const { ctx } = workspace;
  const { step } = await params;
  const index = steps.indexOf(step as Step);
  if (index < 0) notFound();
  if (!ctx) redirect("/today");
  const t = await getTranslations();
  const branch = await db.forContext(ctx, (tx) =>
    tx.branch.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { hours: true } }),
  );
  const next = steps[index + 1];
  const after = next ? `/setup/${next}` : "/today";
  // Steps with one form save and move on together, so nothing typed is left behind.
  const hasForm = step === "salon" || step === "branch" || step === "hours";
  const saveAndContinue = t("setup.saveContinue");
  return (
    <main className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 py-6">
      <p className="text-sm text-muted-foreground">{t("setup.stepOf", { n: index + 1, total: steps.length })}</p>
      <progress value={index + 1} max={steps.length} className="h-2 w-full accent-primary" />
      <PageTitle>{t(`setup.${step as Step}`)}</PageTitle>
      {step === "salon" && <SalonPanel ctx={ctx} submit={saveAndContinue} next={after} />}
      {step === "branch" && <BranchForm action={saveBranch.bind(null, branch.id)} values={branch} submit={saveAndContinue} next={after} />}
      {step === "hours" && (
        <ActionForm action={saveHours.bind(null, branch.id)} submit={saveAndContinue} next={after}>
          <WeekFields days={branch.hours.map((h) => ({ weekday: h.weekday, from: h.openMin, to: h.closeMin }))} />
        </ActionForm>
      )}
      {step === "services" && <ServicesPanel ctx={ctx} />}
      {step === "staff" && <StaffPanel actor={workspace} />}
      {step === "qr" && <QrPanel ctx={ctx} />}
      <div className="flex justify-between gap-2 print:hidden">
        <Button asChild variant="ghost"><Link href="/today">{t("setup.later")}</Link></Button>
        {hasForm ? (
          <Button asChild variant="ghost"><Link href={after}>{t("setup.skip")}</Link></Button>
        ) : (
          <Button asChild><Link href={after}>{next ? t("setup.next") : t("setup.done")}</Link></Button>
        )}
      </div>
    </main>
  );
}
