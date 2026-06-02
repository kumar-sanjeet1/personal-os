import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { ScrollArea } from "@/components/ui/scroll-area";

import { TasksTab } from "@/features/personal/TasksTab";
import { GymTab } from "@/features/personal/GymTab";
import { HabitsTab } from "@/features/personal/HabitsTab";
import { GoalsTab } from "@/features/personal/GoalsTab";
import { LearningsTab } from "@/features/personal/LearningsTab";
import { HistoryTab } from "@/features/personal/HistoryTab";

const TABS = [
  { value: "tasks", label: "Tasks" },
  { value: "gym", label: "Gym" },
  { value: "habits", label: "Habits" },
  { value: "goals", label: "Goals" },
  { value: "learnings", label: "Learnings" },
  { value: "history", label: "History" },
] as const;

export function PersonalPage() {
  return (
    <div className="space-y-6 animate-fade-in">
      <SectionHeader eyebrow="You" title="Personal" />

      <Tabs defaultValue="tasks">
        <ScrollArea className="w-full whitespace-nowrap">
          <TabsList className="w-max">
            {TABS.map((t) => (
              <TabsTrigger key={t.value} value={t.value}>
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </ScrollArea>

        <TabsContent value="tasks">
          <TasksTab />
        </TabsContent>
        <TabsContent value="gym">
          <GymTab />
        </TabsContent>
        <TabsContent value="habits">
          <HabitsTab />
        </TabsContent>
        <TabsContent value="goals">
          <GoalsTab />
        </TabsContent>
        <TabsContent value="learnings">
          <LearningsTab />
        </TabsContent>
        <TabsContent value="history">
          <HistoryTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
