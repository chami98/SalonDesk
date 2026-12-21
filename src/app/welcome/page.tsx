import { redirect } from "next/navigation";
import { isPlatformAdmin } from "@/domain/admin";
import { flowFor, onboardingOf, resumeAt } from "@/domain/first-run";
import { pendingInvites } from "@/domain/invites";
import { findWorkspace } from "@/domain/membership";
import { requireVerified } from "@/domain/session";
import { Wizard } from "@/ui/onboarding/wizard";

export default async function WelcomePage() {
  const s = await requireVerified();
  const workspace = await findWorkspace(s.user.id);
  const row = await onboardingOf(s.user.id);
  // Done already, or in a salon from before the guide existed.
  if (workspace && (!row || row.completedAt)) redirect("/today");
  const invites = workspace ? [] : await pendingInvites(s.user.id);
  // Platform staff have no salon to set up, unless one has invited them.
  if (!workspace && !invites.length && isPlatformAdmin(s.user)) redirect("/admin");
  const role = workspace?.role ?? null;
  return <Wizard user={s.user} workspace={workspace} invites={invites} flow={flowFor(role)} step={resumeAt(row?.step, role)} />;
}
