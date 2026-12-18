import { can } from "@/domain/permissions";
import { requireWorkspace } from "@/domain/session";
import { Checklist } from "@/ui/panels/checklist";
import { TodayScreen } from "@/ui/screens/today";

export default async function TodayPage() {
  const { ctx, role } = await requireWorkspace("today.view");
  return (
    <div className="flex flex-col gap-4">
      {can(role, "salon.manage") && <Checklist ctx={ctx} />}
      <TodayScreen />
    </div>
  );
}
