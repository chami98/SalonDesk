import { requireWorkspace } from "@/domain/session";
import { Attention } from "./list";

export default async function AttentionPage() {
  await requireWorkspace();
  return <Attention />;
}
