import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { isPlatformAdmin } from "./admin";
import { auth } from "./auth";
import { findWorkspace } from "./membership";
import { can, type Permission } from "./permissions";

export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));

/** Signed in, but possibly still waiting for the second step. */
export async function requireSignedIn() {
  const s = await getSession();
  if (!s) redirect("/sign-in");
  return s;
}

export async function requireVerified() {
  const s = await requireSignedIn();
  if (s.user.totpEnabled && !s.session.mfaVerifiedAt) redirect("/verify-2fa");
  return s;
}

/** Every page and action inside the app starts here. */
export async function requireWorkspace(permission?: Permission) {
  const s = await requireVerified();
  const workspace = await findWorkspace(s.user.id);
  if (!workspace) redirect("/welcome");
  if (permission && !can(workspace.role, permission)) redirect("/today");
  return { ...workspace, user: s.user, session: s.session };
}

/** Platform staff only, and only with the second step turned on. */
export async function requireAdmin() {
  const s = await requireVerified();
  if (!isPlatformAdmin(s.user)) notFound();
  if (!s.user.totpEnabled) redirect("/admin/secure");
  return { userId: s.user.id };
}
