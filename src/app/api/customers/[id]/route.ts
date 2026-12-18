import { z } from "zod";
import { apiWorkspace } from "@/app/api/guard";
import { can } from "@/domain/permissions";
import { exportCustomer, toJson } from "@/domain/privacy";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { workspace, error } = await apiWorkspace(request);
  if (error) return error;
  const id = z.uuid().safeParse((await params).id);
  if (!can(workspace.role, "customers.erase") || !id.success) return new Response("Not allowed", { status: 403 });
  const data = await exportCustomer(workspace, id.data).catch(() => null);
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(toJson(data), {
    headers: { "Content-Type": "application/json", "Content-Disposition": 'attachment; filename="customer-data.json"', "Cache-Control": "no-store" },
  });
}
