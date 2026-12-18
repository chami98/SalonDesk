import { can } from "@/domain/permissions";
import { requireWorkspace } from "@/domain/session";
import { DataProvider } from "@/offline/store";
import { LockGate } from "@/ui/pwa/lock";
import { RegisterServiceWorker } from "@/ui/pwa/register";
import { AppHeader } from "@/ui/app-header";
import { AppNav } from "@/ui/app-nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { role, salonName, user } = await requireWorkspace();
  return (
    <DataProvider userId={user.id}>
      <div className="flex min-h-dvh flex-col md:flex-row">
        <AppNav role={role} />
        <main className="mx-auto w-full min-w-0 max-w-3xl px-4 pt-3 pb-28 md:pb-8">
          <AppHeader salonName={salonName} search={can(role, "customers.view")} />
          <LockGate>{children}</LockGate>
          <RegisterServiceWorker />
        </main>
      </div>
    </DataProvider>
  );
}
