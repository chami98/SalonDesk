import { apiWorkspace } from "@/app/api/guard";
import { allow } from "@/db/throttle";
import { can } from "@/domain/permissions";
import { exportSalon, toJson } from "@/domain/privacy";

export async function GET(request: Request) {
  const { workspace, error } = await apiWorkspace(request);
  if (error) return error;
  if (!can(workspace.role, "salon.manage")) return new Response("Not allowed", { status: 403 });
  if (!(await allow(`export-all:${workspace.ctx.tenantId}`, 5, 3600))) return new Response("Too many", { status: 429 });
  return new Response(toJson(await exportSalon(workspace)), {
    headers: { "Content-Type": "application/json", "Content-Disposition": 'attachment; filename="salon-data.json"', "Cache-Control": "no-store" },
  });
}
