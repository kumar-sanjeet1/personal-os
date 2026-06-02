import { DailyBrief } from "@/features/home/DailyBrief";
import { QuickCaptureBar } from "@/features/home/QuickCaptureBar";
import { TodayTaskList } from "@/features/home/TodayTaskList";
import { DelegatedList } from "@/features/home/DelegatedList";
import { ProgressPulse } from "@/features/home/ProgressPulse";

export function HomePage() {
  return (
    <div className="space-y-6 animate-fade-in">
      <DailyBrief />
      <QuickCaptureBar />
      <TodayTaskList />
      <DelegatedList />
      <ProgressPulse />
    </div>
  );
}
