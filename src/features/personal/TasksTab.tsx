import { ListTodo } from "lucide-react";

import { useTasks } from "@/hooks/useTasks";
import { TaskCard } from "@/components/shared/TaskCard";
import { TaskListSkeleton } from "@/components/shared/TaskCardSkeleton";
import { EmptyState, ErrorState } from "@/components/shared/EmptyState";

export function TasksTab() {
  const { data, isLoading, error } = useTasks({
    area: "Personal",
    status: ["todo", "progress", "blocked"],
  });

  if (isLoading) return <TaskListSkeleton count={4} />;
  if (error) return <ErrorState message={(error as Error).message} />;
  if (!data || data.length === 0)
    return (
      <EmptyState
        icon={ListTodo}
        title="No personal tasks"
        hint="Tasks in your personal area will show up here."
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
