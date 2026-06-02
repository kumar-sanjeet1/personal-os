import { useMemo, useState } from "react";
import { Inbox } from "lucide-react";

import { useBacklog } from "@/hooks/useBacklog";
import { TaskCard } from "@/components/shared/TaskCard";
import { TaskListSkeleton } from "@/components/shared/TaskCardSkeleton";
import { EmptyState, ErrorState } from "@/components/shared/EmptyState";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { BacklogFilters, type BacklogArea } from "./BacklogFilters";

export function BacklogPage() {
  const { data, isLoading, error } = useBacklog();
  const [area, setArea] = useState<BacklogArea>("all");

  const tasks = useMemo(() => {
    const list = data ?? [];
    if (area === "all") return list;
    return list.filter((t) => t.area === area);
  }, [data, area]);

  return (
    <div className="space-y-6 animate-fade-in">
      <SectionHeader
        eyebrow="Someday / unscheduled"
        title="Backlog"
        action={<BacklogFilters value={area} onChange={setArea} />}
      />

      {isLoading ? (
        <TaskListSkeleton count={4} />
      ) : error ? (
        <ErrorState message={(error as Error).message} />
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="Backlog is clear"
          hint="Unscheduled ideas and someday items land here."
        />
      ) : (
        <div className="space-y-2">
          {tasks.map((t) => (
            <TaskCard key={t.id} task={t} />
          ))}
        </div>
      )}
    </div>
  );
}
