import { requireWorkspace } from "@/domain/session";
import { Campaign } from "./campaign";

export default async function MarketingPage() {
  await requireWorkspace("salon.manage");
  return <Campaign />;
}
