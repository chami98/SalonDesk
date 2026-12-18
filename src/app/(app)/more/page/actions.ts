"use server";

import { run, type State } from "@/app/_actions/run";
import { DomainError } from "@/domain/errors";
import { MAX_IMAGE_BYTES, saveImage } from "@/domain/media";
import { savePage } from "@/domain/page";

/** `input` is validated by savePage; its type here would promise nothing. */
export async function savePageAction(input: unknown): Promise<State> {
  return run("salon.manage", (w) => savePage(w, input as Parameters<typeof savePage>[1]));
}

export async function uploadImage(form: FormData): Promise<State & { id?: string }> {
  let id: string | undefined;
  const state = await run("salon.manage", async (w) => {
    const file = form.get("file");
    if (!(file instanceof File) || file.size > MAX_IMAGE_BYTES) throw new DomainError("invalid");
    id = await saveImage(w, new Uint8Array(await file.arrayBuffer()));
  });
  return { ...state, id };
}
