import { apiWorkspace } from "@/app/api/guard";
import { depositSlip } from "@/domain/deposits";
import { can } from "@/domain/permissions";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { workspace, error } = await apiWorkspace(request);
  if (error) return error;
  if (!can(workspace.role, "booking.manage")) return new Response("Not allowed", { status: 403 });
  const slip = await depositSlip(workspace, (await params).id).catch(() => null);
  if (!slip) return new Response("Not found", { status: 404 });
  return new Response(slip.bytes as BodyInit, { headers: { "Content-Type": slip.mime, "Cache-Control": "no-store" } });
}
