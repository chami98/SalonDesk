import "server-only";
import { findWorkspace } from "@/domain/membership";
import { getSession } from "@/domain/session";

/** For JSON endpoints: answers with a status instead of redirecting. */
export async function apiWorkspace(request: Request) {
  const origin = request.headers.get("origin");
  if (request.method !== "GET" && origin && origin !== new URL(process.env.BETTER_AUTH_URL ?? request.url).origin) {
    return { error: new Response("Bad origin", { status: 403 }) } as const;
  }
  const s = await getSession();
  if (!s || (s.user.totpEnabled && !s.session.mfaVerifiedAt)) {
    return { error: new Response("Sign in", { status: 401 }) } as const;
  }
  const workspace = await findWorkspace(s.user.id);
  if (!workspace) return { error: new Response("No salon", { status: 403 }) } as const;
  return { workspace } as const;
}
