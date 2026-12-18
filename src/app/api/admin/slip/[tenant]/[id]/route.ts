import { isPlatformAdmin, paymentSlip } from "@/domain/admin";
import { getSession } from "@/domain/session";

export async function GET(_: Request, { params }: { params: Promise<{ tenant: string; id: string }> }) {
  const s = await getSession();
  if (!s || !isPlatformAdmin(s.user) || !s.user.totpEnabled || !s.session.mfaVerifiedAt) return new Response("Not found", { status: 404 });
  const { tenant, id } = await params;
  const slip = await paymentSlip({ userId: s.user.id }, tenant, id).catch(() => null);
  if (!slip) return new Response("Not found", { status: 404 });
  return new Response(slip.bytes as BodyInit, { headers: { "Content-Type": slip.mime, "Cache-Control": "no-store" } });
}
