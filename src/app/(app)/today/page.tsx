import { onboardingOf } from "@/domain/first-run";
import { can } from "@/domain/permissions";
import { requireWorkspace } from "@/domain/session";
import { Tour } from "@/ui/onboarding/tour";
import { Checklist } from "@/ui/panels/checklist";
import { TodayScreen } from "@/ui/screens/today";

export default async function TodayPage({ searchParams }: { searchParams: Promise<{ tour?: string }> }) {
  const { ctx, role, user } = await requireWorkspace("today.view");
  const replay = (await searchParams).tour === "1";
  const onboarding = await onboardingOf(user.id);
  // Offered once after the first-run guide, and again whenever it is asked for.
  const tour = replay || Boolean(onboarding?.completedAt && !onboarding.tourDoneAt);
  return (
    <div data-wide className="flex flex-col gap-4">
      <TodayScreen />
      {can(role, "salon.manage") && <Checklist ctx={ctx} />}
      {tour && <Tour key={String(replay)} replay={replay} />}
    </div>
  );
}
