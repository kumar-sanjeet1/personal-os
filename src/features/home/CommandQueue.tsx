import { Link } from "react-router-dom";
import { ArrowRight, Flame } from "lucide-react";

import { useTasks } from "@/hooks/useTasks";
import { TaskCard } from "@/components/shared/TaskCard";
import { TaskListSkeleton } from "@/components/shared/TaskCardSkeleton";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { commandQueue } from "@/lib/commandCenter";

export function CommandQueue() {
  const tasks = useTasks();
  const items = commandQueue(tasks.data ?? [], 3);

  return (
    <section>
      <SectionHeader
        eyebrow="Command"
        title="Today Command Queue"
        action={
          <Link to="/backlog" className="inline-flex items-center gap-1 text-xs font-medium text-orbit-primary">
            More work <ArrowRight className="h-3 w-3" aria-hidden />
          </Link>
        }
      />
      {tasks.isLoading ? (
        <TaskListSkeleton count={3} />
      ) : items.length > 0 ? (
        <div className="space-y-2.5">
          {items.map((task) => (
            <TaskCard key={task.id} task={task} />
          ))}
        </div>
      ) : (
        <EmptyState icon={Flame} title="No urgent queue" hint="Nothing is screaming for attention right now." />
      )}
    </section>
  );
}
