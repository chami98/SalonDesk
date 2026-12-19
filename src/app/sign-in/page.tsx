import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { googleEnabled } from "@/domain/auth";
import { getSession } from "@/domain/session";
import { AuthFrame } from "@/ui/auth-frame";
import { SignInForm } from "./form";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await getSession()) redirect("/today");
  const t = await getTranslations("auth");
  return (
    <AuthFrame title={t("title")}>
      <SignInForm google={googleEnabled} googleFailed={Boolean((await searchParams).error)} />
    </AuthFrame>
  );
}
