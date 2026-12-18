import { requireWorkspace } from "@/domain/session";
import { CalendarScreen } from "@/ui/screens/calendar";

export default async function CalendarPage() {
  await requireWorkspace("calendar.view");
  return <CalendarScreen />;
}
