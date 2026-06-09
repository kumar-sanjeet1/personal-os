import { DailyBrief } from "@/features/home/DailyBrief";
import { QuickCaptureBar } from "@/features/home/QuickCaptureBar";
import { TodayTaskList } from "@/features/home/TodayTaskList";
import { DelegatedList } from "@/features/home/DelegatedList";
import { ProgressPulse } from "@/features/home/ProgressPulse";
import { CoachPanel } from "@/features/home/CoachPanel";

export function HomePage() {
  return (
    <div className="space-y-6 animate-fade-in">
      <DailyBrief />
      <CoachPanel />
      <QuickCaptureBar />
      <TodayTaskList />
      <DelegatedList />
      <ProgressPulse />
    </div>
  );
}
