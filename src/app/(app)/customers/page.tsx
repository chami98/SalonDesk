import { requireWorkspace } from "@/domain/session";
import { CustomersScreen } from "@/ui/screens/customers";

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string; add?: string }> }) {
  await requireWorkspace("customers.view");
  const { q = "", add } = await searchParams;
  return <CustomersScreen key={`${q}|${add ?? ""}`} query={q.slice(0, 40)} adding={Boolean(add)} />;
}
