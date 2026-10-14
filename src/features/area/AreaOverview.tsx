import { Layers } from "lucide-react";
import { Link } from "react-router-dom";

import { useStreams } from "@/hooks/useStreams";
import { useGoals } from "@/hooks/useGoals";
import { useTasks } from "@/hooks/useTasks";
import { EmptyState, ErrorState } from "@/components/shared/EmptyState";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { TaskCard } from "@/components/shared/TaskCard";
import { TaskListSkeleton } from "@/components/shared/TaskCardSkeleton";
import { StreamTile } from "@/features/area/StreamTile";

const OPEN_STATUSES = ["todo", "progress", "review", "blocked"] as const;

export function AreaOverview({ area }: { area: "work" | "personal" }) {
  const base = area === "work" ? "/work" : "/personal";
  const taskArea = area === "work" ? "Work" : "Personal";

  const { data: streams, isLoading: streamsLoading, error: streamsError } = useStreams({ areaKind: area });
  const { data: goals } = useGoals();
  const { data: tasks, isLoading: tasksLoading, error: tasksError } = useTasks({
    area: taskArea,
    status: [...OPEN_STATUSES],
  });

  const isLoading = streamsLoading || tasksLoading;
  const error = streamsError || tasksError;

  if (isLoading) return <TaskListSkeleton count={4} />;

  if (error) {
    return <ErrorState message={(error as Error).message} />;
  }

  if (!streams || streams.length === 0) {
    return (
      <div className="space-y-6 animate-fade-in">
        <SectionHeader
          eyebrow={area === "work" ? "Company" : "Life"}
          title={area === "work" ? "Work" : "Personal"}
        />
        <EmptyState
          icon={Layers}
          title="No streams yet"
          hint={
            area === "work"
              ? "Company streams will appear here once they're set up."
              : "Personal streams will appear here once they're set up."
          }
        />
      </div>
    );
  }

  // Compute active task count per stream
  const tasksByStream = new Map<string, typeof tasks>();
  const generalTasks: typeof tasks = [];

  for (const task of tasks ?? []) {
    if (task.streamId) {
      const list = tasksByStream.get(task.streamId) ?? [];
      list.push(task);
      tasksByStream.set(task.streamId, list);
    } else {
      generalTasks.push(task);
    }
  }

  // Compute mean goal progress per stream
  function streamProgress(streamId: string): number {
    const streamGoals = (goals ?? []).filter((g) => g.streamId === streamId);
    if (streamGoals.length === 0) return 0;
    const mean = streamGoals.reduce((sum, g) => sum + g.progress, 0) / streamGoals.length;
    return Math.round(mean);
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <SectionHeader
        eyebrow={area === "work" ? "Company" : "Life"}
        title={area === "work" ? "Work" : "Personal"}
      />

      {/* Stream tiles grid */}
      <div className="grid grid-cols-2 gap-3">
        {streams.map((stream) => (
          <StreamTile
            key={stream.id}
            stream={stream}
            activeCount={tasksByStream.get(stream.id)?.length ?? 0}
            progress={streamProgress(stream.id)}
            to={`${base}/${stream.id}`}
          />
        ))}
      </div>

      {/* Tasks by stream */}
      {streams.map((stream) => {
        const streamTasks = tasksByStream.get(stream.id);
        if (!streamTasks || streamTasks.length === 0) return null;
        return (
          <div key={stream.id}>
            <SectionHeader
              title={stream.name}
              action={
                <Link
                  to={`${base}/${stream.id}`}
                  className="text-xs text-muted-foreground hover:text-foreground"
                >
                  see all
                </Link>
              }
            />
            <div className="space-y-2.5">
              {streamTasks.map((task) => (
                <TaskCard key={task.id} task={task} />
              ))}
            </div>
          </div>
        );
      })}

      {/* General / unstreamed tasks */}
      {generalTasks.length > 0 && (
        <div>
          <SectionHeader title="General" />
          <div className="space-y-2.5">
            {generalTasks.map((task) => (
              <TaskCard key={task.id} task={task} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
