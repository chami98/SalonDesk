import "server-only";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { DomainError, type ErrorCode } from "@/domain/errors";
import type { Permission } from "@/domain/permissions";
import { requireWorkspace } from "@/domain/session";

export type State = { ok?: boolean; error?: ErrorCode };
type Workspace = Awaited<ReturnType<typeof requireWorkspace>>;

/** Authenticates, runs the work, and turns expected failures into form errors. */
export async function run(permission: Permission | undefined, work: (w: Workspace) => Promise<unknown>): Promise<State> {
  const workspace = await requireWorkspace(permission);
  try {
    await work(workspace);
  } catch (e) {
    if (e instanceof DomainError) return { error: e.code };
    if (e instanceof ZodError) return { error: "invalid" };
    throw e;
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export const text = (form: FormData, name: string) => String(form.get(name) ?? "");
export const checked = (form: FormData, name: string) => form.get(name) === "on";
