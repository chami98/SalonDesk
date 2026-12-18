import { apiWorkspace } from "@/app/api/guard";
import { can } from "@/domain/permissions";
import { photo } from "@/domain/profile";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { workspace, error } = await apiWorkspace(request);
  if (error) return error;
  if (!can(workspace.role, "customers.view")) return new Response("Not allowed", { status: 403 });
  const found = await photo(workspace, (await params).id).catch(() => null);
  if (!found) return new Response("Not found", { status: 404 });
  return new Response(found.bytes as BodyInit, { headers: { "Content-Type": found.mime, "Cache-Control": "private, no-store" } });
}
