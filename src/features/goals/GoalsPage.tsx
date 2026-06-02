import { Target } from "lucide-react";

import { EmptyState, ErrorState } from "@/components/shared/EmptyState";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { TaskCardSkeleton } from "@/components/shared/TaskCardSkeleton";
import { useGoals } from "@/hooks/useGoals";

import { GoalCard } from "@/features/goals/GoalCard";

export function GoalsPage() {
  const { data, isLoading, error } = useGoals();

  return (
    <div className="space-y-6 animate-fade-in">
      <SectionHeader eyebrow="Outcomes" title="Goals" />

      {isLoading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <TaskCardSkeleton key={i} />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={(error as Error).message} />
      ) : !data || data.length === 0 ? (
        <EmptyState
          icon={Target}
          title="No goals yet"
          hint="Goals track measurable outcomes over time."
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {data.map((goal) => (
            <GoalCard key={goal.id} goal={goal} />
          ))}
        </div>
      )}
    </div>
  );
}
