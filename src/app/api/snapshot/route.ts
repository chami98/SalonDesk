import { z } from "zod";
import { snapshot } from "@/domain/snapshot";
import { apiWorkspace } from "../guard";

const range = z.object({ from: z.iso.date(), to: z.iso.date() });

export async function GET(request: Request) {
  const { workspace, error } = await apiWorkspace(request);
  if (error) return error;
  const parsed = range.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  return Response.json(await snapshot(workspace, parsed.success ? parsed.data : undefined), {
    headers: { "cache-control": "no-store" },
  });
}
