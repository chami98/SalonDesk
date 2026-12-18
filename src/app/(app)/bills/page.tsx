import { requireWorkspace } from "@/domain/session";
import { BillsScreen } from "@/ui/screens/bills";

export default async function BillsPage() {
  await requireWorkspace("bill.create");
  return <BillsScreen />;
}
