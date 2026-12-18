import { requireWorkspace } from "@/domain/session";
import { CustomersScreen } from "@/ui/screens/customers";

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireWorkspace("customers.view");
  const { q = "" } = await searchParams;
  return <CustomersScreen key={q} query={q.slice(0, 40)} />;
}
