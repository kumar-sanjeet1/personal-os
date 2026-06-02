import { Flame } from "lucide-react";

import { useHabits } from "@/hooks/useHabits";
import { TaskListSkeleton } from "@/components/shared/TaskCardSkeleton";
import { EmptyState, ErrorState } from "@/components/shared/EmptyState";

import { HabitCard } from "@/features/personal/HabitCard";

export function HabitsTab() {
  const { data, isLoading, error } = useHabits();

  if (isLoading) return <TaskListSkeleton count={3} />;
  if (error) return <ErrorState message={(error as Error).message} />;
  if (!data || data.length === 0)
    return (
      <EmptyState
        icon={Flame}
        title="No habits yet"
        hint="Habits you track will appear here with a 7-day streak strip."
      />
    );

  return (
    <div className="space-y-3">
      {data.map((habit) => (
        <HabitCard key={habit.id} habit={habit} />
      ))}
    </div>
  );
}
