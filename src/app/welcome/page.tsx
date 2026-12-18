import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { findWorkspace } from "@/domain/membership";
import { requireVerified } from "@/domain/session";
import { AuthFrame } from "@/ui/auth-frame";
import { WelcomeForm } from "./form";

export default async function WelcomePage() {
  const s = await requireVerified();
  if (await findWorkspace(s.user.id)) redirect("/today");
  const t = await getTranslations("welcome");
  return (
    <AuthFrame title={t("title")}>
      <WelcomeForm />
    </AuthFrame>
  );
}
