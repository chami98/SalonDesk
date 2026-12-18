import { apiWorkspace } from "@/app/api/guard";
import { monthInput, salarySheet } from "@/domain/money-book";
import { can } from "@/domain/permissions";
import { toCsv } from "@/lib/csv";

export async function GET(request: Request) {
  const { workspace, error } = await apiWorkspace(request);
  if (error) return error;
  const month = monthInput.safeParse(new URL(request.url).searchParams.get("month"));
  if (!can(workspace.role, "money.manage") || !month.success) return new Response("Not allowed", { status: 403 });
  const { lines } = await salarySheet(workspace, month.data);
  const keys = ["basic", "allowance", "commission", "gross", "epfEmployee", "advances", "net", "epfEmployer", "etfEmployer"] as const;
  const rows = [["name", ...keys], ...lines.map((l) => [l.name, ...keys.map((k) => (l[k] / 100).toFixed(2))])];
  return new Response(toCsv(rows), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="salaries-${month.data}.csv"`, "Cache-Control": "no-store" },
  });
}
