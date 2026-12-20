import { Check } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { brand } from "@/config/brand";
import { googleEnabled } from "@/domain/auth";
import { getSession } from "@/domain/session";
import { SignInForm } from "./form";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await getSession()) redirect("/today");
  const t = await getTranslations("auth");
  // Always in the brand's black and red, like the landing page.
  return (
    <div className="bold grid min-h-dvh bg-background text-foreground lg:grid-cols-2">
      <main className="glow grid content-center px-4 py-10 md:px-8">
        <div className="mx-auto flex w-full max-w-sm flex-col gap-6">
          <div className="flex flex-col gap-1">
            <Link href="/" className="flex min-h-12 items-center self-start font-display text-2xl font-semibold text-primary">{brand.name}</Link>
            <h1 className="text-3xl font-semibold">{t("title")}</h1>
          </div>
          <SignInForm google={googleEnabled} googleFailed={Boolean((await searchParams).error)} />
          <p className="text-sm text-muted-foreground">{t("newHere")}</p>
        </div>
      </main>
      <aside aria-label={t("about", { brand: brand.name })} className="glow hidden content-center border-l bg-card px-12 py-10 lg:grid">
        <div className="mx-auto flex max-w-md flex-col gap-6">
          <p className="font-display text-5xl leading-tight text-balance">{t("headline")}</p>
          <ul className="flex flex-col gap-3">
            {(["benefit1", "benefit2", "benefit3"] as const).map((key) => (
              <li key={key} className="flex items-start gap-3">
                <Check aria-hidden className="mt-1 size-4 shrink-0 text-primary" />
                {t(key)}
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
