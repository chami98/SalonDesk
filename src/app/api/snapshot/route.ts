import { z } from "zod";
import { snapshot } from "@/domain/snapshot";
import { apiWorkspace } from "../guard";

const range = z.object({ from: z.iso.date(), to: z.iso.date() });

export async function GET(request: Request) {
  const { workspace, error } = await apiWorkspace(request);
  if (error) return error;
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const parsed = range.safeParse(params);
  const device = z.uuid().safeParse(params.device);
  return Response.json(await snapshot(workspace, parsed.success ? parsed.data : undefined, device.success ? device.data : undefined), {
    headers: { "cache-control": "no-store" },
  });
}
