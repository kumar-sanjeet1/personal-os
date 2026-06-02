import { History } from "lucide-react";

import { useTasks } from "@/hooks/useTasks";
import { TaskCard } from "@/components/shared/TaskCard";
import { TaskListSkeleton } from "@/components/shared/TaskCardSkeleton";
import { EmptyState, ErrorState } from "@/components/shared/EmptyState";

export function HistoryTab() {
  const { data, isLoading, error } = useTasks({ area: "Personal", status: ["done", "skipped"] });

  if (isLoading) return <TaskListSkeleton count={4} />;
  if (error) return <ErrorState message={(error as Error).message} />;
  if (!data || data.length === 0)
    return (
      <EmptyState
        icon={History}
        title="Nothing completed yet"
        hint="Completed and skipped tasks will be archived here."
      />
    );

  return (
    <div className="space-y-2.5">
      {data.map((task) => (
        <TaskCard key={task.id} task={task} />
      ))}
    </div>
  );
}
