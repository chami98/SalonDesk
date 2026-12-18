import { apiWorkspace } from "@/app/api/guard";
import { reportPdf } from "@/app/_reports/pdf";
import { reportTables } from "@/app/_reports/tables";
import { db } from "@/db";
import { allow } from "@/db/throttle";
import { entitlements } from "@/domain/entitlements";
import { can } from "@/domain/permissions";
import { report } from "@/domain/reports";
import { toCsv } from "@/lib/csv";
import { parseRange } from "@/lib/range";

export async function GET(request: Request, { params }: { params: Promise<{ format: string }> }) {
  const { workspace, error } = await apiWorkspace(request);
  if (error) return error;
  const { format } = await params;
  if (format !== "csv" && format !== "pdf") return new Response("Not found", { status: 404 });
  if (!can(workspace.role, "reports.view")) return new Response("Not allowed", { status: 403 });
  if (!(await allow(`export:${workspace.ctx.userId}`, 30, 600))) return new Response("Too many", { status: 429 });

  const plan = await db.forContext(workspace.ctx, (tx) => entitlements(tx, workspace.ctx.tenantId));
  if (!plan.features.includes("export")) return new Response("Exporting is not in your plan", { status: 402 });

  const range = parseRange(Object.fromEntries(new URL(request.url).searchParams));
  const figures = await report(workspace, range);
  const salon = await db.forContext(workspace.ctx, (tx) => tx.tenant.findUniqueOrThrow({ where: { id: workspace.ctx.tenantId } }));
  const tables = await reportTables(figures, format === "csv");
  const name = `report-${range.from}-to-${range.to}.${format}`;
  const headers = { "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" };

  if (format === "csv") {
    const rows = tables.flatMap((t) => [[t.title], t.head, ...t.rows, []]);
    return new Response(toCsv(rows), { headers: { ...headers, "Content-Type": "text/csv; charset=utf-8" } });
  }
  try {
    const pdf = await reportPdf(salon.name, `${range.from} – ${range.to}`, tables);
    return new Response(pdf as BodyInit, { headers: { ...headers, "Content-Type": "application/pdf" } });
  } catch (e) {
    console.error("pdf:", e instanceof Error ? e.message : e);
    return new Response("PDF is not available on this server. Use CSV.", { status: 503 });
  }
}
