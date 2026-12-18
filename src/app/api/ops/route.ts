import { z } from "zod";
import { opInput, runOp, type OpOutcome } from "@/domain/ops";
import { apiWorkspace } from "../guard";

const body = z.object({ ops: z.array(opInput).min(1).max(100) });

export async function POST(request: Request) {
  const { workspace, error } = await apiWorkspace(request);
  if (error) return error;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new Response("Bad request", { status: 400 });
  // In order: later operations may depend on earlier ones.
  const results: OpOutcome[] = [];
  for (const op of parsed.data.ops) results.push(await runOp(workspace, op));
  return Response.json({ results });
}
