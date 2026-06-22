import { DailyBrief } from "@/features/home/DailyBrief";
import { QuickCaptureBar } from "@/features/home/QuickCaptureBar";
import { TodayTaskList } from "@/features/home/TodayTaskList";
import { DelegatedList } from "@/features/home/DelegatedList";
import { ProgressPulse } from "@/features/home/ProgressPulse";
import { CoachPanel } from "@/features/home/CoachPanel";
import { CommandQueue } from "@/features/home/CommandQueue";
import { NeedsDecisionCard } from "@/features/home/NeedsDecisionCard";
import { LocalReminderPrompt } from "@/features/home/LocalReminderPrompt";
import { InstallAppPrompt } from "@/features/home/InstallAppPrompt";
import { useWorkspaceOwnerId } from "@/hooks/useOrbitSession";
import { isOwnerLike } from "@/lib/team";

export function HomePage() {
  const actor = useWorkspaceOwnerId();
  const showOwnerPanels = isOwnerLike(actor.role, actor.ownerId === actor.currentUserId);

  return (
    <div className="space-y-6 animate-fade-in">
      <DailyBrief />
      <InstallAppPrompt />
      <LocalReminderPrompt />
      <CoachPanel />
      <CommandQueue />
      {showOwnerPanels && <NeedsDecisionCard />}
      <QuickCaptureBar />
      <TodayTaskList />
      {showOwnerPanels && <DelegatedList />}
      <ProgressPulse />
    </div>
  );
}
