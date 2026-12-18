import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { requireSignedIn } from "@/domain/session";
import { AuthFrame } from "@/ui/auth-frame";
import { SignOutButton } from "@/ui/sign-out-button";
import { VerifyForm } from "./form";

export default async function VerifyPage() {
  const s = await requireSignedIn();
  if (!s.user.totpEnabled || s.session.mfaVerifiedAt) redirect("/today");
  const t = await getTranslations("mfa");
  return (
    <AuthFrame title={t("title")}>
      <VerifyForm />
      <SignOutButton />
    </AuthFrame>
  );
}
