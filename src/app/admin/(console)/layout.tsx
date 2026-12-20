import { Store } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { brand } from "@/config/brand";
import { findWorkspace } from "@/domain/membership";
import { requireAdmin } from "@/domain/session";
import { loadAdmin } from "@/ui/admin/data";
import { AdminNav } from "@/ui/admin/nav";
import { Button } from "@/ui/button";
import { SignOutButton } from "@/ui/sign-out-button";

export const metadata = { robots: { index: false } };

/** Every page still calls requireAdmin itself: a layout is not re-run on each navigation. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { userId } = await requireAdmin();
  const t = await getTranslations("admin");
  const { payments, tickets } = await loadAdmin();
  const ownSalon = await findWorkspace(userId);
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b bg-card px-4 py-2 md:sticky md:top-0 md:h-dvh md:w-60 md:flex-col md:items-stretch md:justify-start md:border-r md:border-b-0 md:p-3">
        <p className="md:px-3 md:py-2">
          <span className="block font-display text-xl font-semibold text-primary">{brand.name}</span>
          <span className="block text-sm text-muted-foreground">{t("title")}</span>
        </p>
        <AdminNav counts={{ paymentsNav: payments.length, supportNav: tickets.filter((k) => !k.reply).length }} />
        <div className="flex gap-2 md:mt-auto md:flex-col">
          {ownSalon && (
            <Button asChild variant="ghost">
              <Link href="/today"><Store aria-hidden /><span className="max-md:sr-only">{t("mySalon")}</span></Link>
            </Button>
          )}
          <SignOutButton />
        </div>
      </div>
      <main className="mx-auto flex w-full min-w-0 max-w-5xl flex-col gap-4 px-4 pt-4 pb-28 md:px-8 md:py-6">{children}</main>
    </div>
  );
}
