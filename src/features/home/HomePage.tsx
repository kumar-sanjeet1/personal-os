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

export function HomePage() {
  return (
    <div className="space-y-6 animate-fade-in">
      <DailyBrief />
      <InstallAppPrompt />
      <LocalReminderPrompt />
      <CoachPanel />
      <CommandQueue />
      <NeedsDecisionCard />
      <QuickCaptureBar />
      <TodayTaskList />
      <DelegatedList />
      <ProgressPulse />
    </div>
  );
}
