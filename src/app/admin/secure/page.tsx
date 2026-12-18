import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { isPlatformAdmin } from "@/domain/admin";
import { requireVerified } from "@/domain/session";
import { TotpSettings } from "@/app/(app)/more/security/totp";

/** An admin without the second step sets it up here; they may have no salon. */
export default async function SecureAdmin() {
  const s = await requireVerified();
  if (!isPlatformAdmin(s.user)) notFound();
  if (s.user.totpEnabled) redirect("/admin");
  const t = await getTranslations("admin");
  return (
    <main className="mx-auto flex max-w-sm flex-col gap-4 p-4">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <p>{t("needTotp")}</p>
      <TotpSettings enabled={false} />
      <Link href="/admin" className="underline">{t("continue")}</Link>
    </main>
  );
}
