import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { acceptInviteAction } from "@/app/actions";
import { isPlatformAdmin } from "@/domain/admin";
import { pendingInvites } from "@/domain/invites";
import { findWorkspace } from "@/domain/membership";
import { requireVerified } from "@/domain/session";
import { Button } from "@/ui/button";
import { AuthFrame } from "@/ui/auth-frame";
import { WelcomeForm } from "./form";

export default async function WelcomePage() {
  const s = await requireVerified();
  if (await findWorkspace(s.user.id)) redirect("/today");
  const t = await getTranslations("welcome");
  const invites = await pendingInvites(s.user.id);
  // Platform staff have no salon to set up, unless one has invited them.
  if (!invites.length && isPlatformAdmin(s.user)) redirect("/admin");
  const tr = await getTranslations();
  return (
    <AuthFrame title={t("title")}>
      {invites.map((i) => (
        <form key={i.staffId} action={acceptInviteAction.bind(null, i.staffId)} className="flex flex-col gap-2 rounded-xl border bg-card shadow-card p-4">
          <p>{tr("welcome.invitedTo", { salon: i.salonName, role: tr(`roles.${i.role}`) })}</p>
          <Button type="submit">{tr("welcome.join")}</Button>
        </form>
      ))}
      <WelcomeForm />
    </AuthFrame>
  );
}
