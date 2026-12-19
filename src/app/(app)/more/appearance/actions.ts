"use server";

import { run, type State } from "@/app/_actions/run";
import { setPageTheme } from "@/domain/page";

export async function savePublicTheme(theme: string): Promise<State> {
  return run("salon.manage", (w) => setPageTheme(w, String(theme)));
}
