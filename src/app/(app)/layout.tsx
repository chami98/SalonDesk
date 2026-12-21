import { redirect } from "next/navigation";
import { onboardingOf } from "@/domain/first-run";
import { salonLogo } from "@/domain/page";
import { can } from "@/domain/permissions";
import { requireWorkspace } from "@/domain/session";
import { DataProvider } from "@/offline/store";
import { LockGate } from "@/ui/pwa/lock";
import { RegisterServiceWorker } from "@/ui/pwa/register";
import { AppHeader } from "@/ui/app-header";
import { AppNav } from "@/ui/app-nav";
import { NotifyProvider } from "@/ui/notify";
import { Breadcrumbs } from "@/ui/breadcrumbs";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { ctx, role, salonName, user } = await requireWorkspace();
  // Someone part-way through the first-run guide goes back to where they were.
  const onboarding = await onboardingOf(user.id);
  if (onboarding && !onboarding.completedAt) redirect("/welcome");
  const logoId = await salonLogo(ctx);
  return (
    <DataProvider userId={user.id}>
      <div className="flex min-h-dvh flex-col md:flex-row">
        <AppNav role={role} salonName={salonName} logoId={logoId} />
        <main className="mx-auto w-full min-w-0 max-w-3xl px-4 pt-3 pb-28 md:px-8 md:pb-8 has-[[data-wide]]:max-w-6xl">
          <AppHeader salonName={salonName} logoId={logoId} search={can(role, "customers.view")} userName={user.name} />
          <Breadcrumbs />
          <NotifyProvider><LockGate>{children}</LockGate></NotifyProvider>
          <RegisterServiceWorker />
        </main>
      </div>
    </DataProvider>
  );
}
