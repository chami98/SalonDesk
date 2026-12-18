import { requireWorkspace } from "@/domain/session";
import { AppNav } from "@/ui/app-nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { role, salonName } = await requireWorkspace();
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <AppNav role={role} />
      <main className="mx-auto w-full max-w-3xl px-4 pt-4 pb-28 md:pb-8">
        <p className="mb-2 truncate text-sm text-muted-foreground">{salonName}</p>
        {children}
      </main>
    </div>
  );
}
