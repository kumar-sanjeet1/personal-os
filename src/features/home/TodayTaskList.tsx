import { AlertCircle, CalendarDays } from "lucide-react";

import { useTasks } from "@/hooks/useTasks";
import { TaskCard } from "@/components/shared/TaskCard";
import { TaskListSkeleton } from "@/components/shared/TaskCardSkeleton";
import { EmptyState, ErrorState } from "@/components/shared/EmptyState";
import { SectionHeader } from "@/components/shared/SectionHeader";
import type { TaskStatus } from "@/types/domain";
import { useWorkspaceOwnerId } from "@/hooks/useOrbitSession";
import { visibleTasksForActor } from "@/lib/team";

const ACTIVE: TaskStatus[] = ["todo", "progress", "review", "blocked"];

export function TodayTaskList() {
  const actor = useWorkspaceOwnerId();
  const today = useTasks({ dueToday: true, status: ACTIVE });
  const overdue = useTasks({ overdue: true, status: ACTIVE });

  const loading = today.isLoading || overdue.isLoading;
  const error = today.error || overdue.error;
  const overdueItems = visibleTasksForActor(overdue.data ?? [], {
    displayName: actor.displayName,
    role: actor.role,
    isWorkspaceOwner: actor.ownerId === actor.currentUserId,
  });
  const todayItems = visibleTasksForActor(today.data ?? [], {
    displayName: actor.displayName,
    role: actor.role,
    isWorkspaceOwner: actor.ownerId === actor.currentUserId,
  });

  return (
    <section>
      <SectionHeader eyebrow="Focus" title="Today's plan" />
      {loading ? (
        <TaskListSkeleton />
      ) : error ? (
        <ErrorState message={(error as Error).message} />
      ) : (
        <div className="space-y-4">
          {overdueItems.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-orbit-urgent">
                <AlertCircle className="h-3.5 w-3.5" aria-hidden />
                Overdue
              </div>
              <div className="space-y-2">
                {overdueItems.map((t) => (
                  <TaskCard key={t.id} task={t} />
                ))}
              </div>
            </div>
          )}

          {todayItems.length > 0 ? (
            <div className="space-y-2">
              {todayItems.map((t) => (
                <TaskCard key={t.id} task={t} />
              ))}
            </div>
          ) : overdueItems.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="Nothing due today"
              hint={actor.ownerId === actor.currentUserId ? "Capture a task or enjoy the clear runway." : "No assigned work is due for you today."}
            />
          ) : null}
        </div>
      )}
    </section>
  );
}
