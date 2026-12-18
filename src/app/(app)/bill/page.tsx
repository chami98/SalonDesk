import { requireWorkspace } from "@/domain/session";
import { BillScreen } from "@/ui/screens/bill";

export default async function BillPage({ searchParams }: { searchParams: Promise<{ booking?: string }> }) {
  await requireWorkspace("bill.create");
  return <BillScreen bookingId={(await searchParams).booking} />;
}
