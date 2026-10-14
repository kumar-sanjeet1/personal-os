import { useMemo, useState } from "react";
import { Archive, Search } from "lucide-react";

import { EmptyState, ErrorState } from "@/components/shared/EmptyState";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { TaskCard } from "@/components/shared/TaskCard";
import { TaskListSkeleton } from "@/components/shared/TaskCardSkeleton";
import { Input } from "@/components/ui/input";
import { useTasks } from "@/hooks/useTasks";
import { cn } from "@/lib/utils";
import type { Task, TaskStatus } from "@/types/domain";

type ArchiveFilter = "all" | "work" | "personal" | "done" | "skipped";

const FILTERS: { id: ArchiveFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "work", label: "Work" },
  { id: "personal", label: "Personal" },
  { id: "done", label: "Done" },
  { id: "skipped", label: "Skipped" },
];

function matchesFilter(task: Task, filter: ArchiveFilter): boolean {
  if (filter === "all") return true;
  if (filter === "work") return task.area === "Work";
  if (filter === "personal") return task.area === "Personal";
  return task.status === filter;
}

function taskSearchText(task: Task): string {
  return [
    task.title,
    task.description,
    task.stream,
    task.project,
    task.goal,
    task.owner,
    task.tag,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

export function CompletedPage() {
  const [filter, setFilter] = useState<ArchiveFilter>("all");
  const [query, setQuery] = useState("");
  const { data, isLoading, error } = useTasks({ status: ["done", "skipped"] as TaskStatus[] });

  const tasks = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (data ?? [])
      .filter((task) => matchesFilter(task, filter))
      .filter((task) => !needle || taskSearchText(task).includes(needle))
      .sort((a, b) => {
        const aTime = a.dueAt ? new Date(a.dueAt).getTime() : 0;
        const bTime = b.dueAt ? new Date(b.dueAt).getTime() : 0;
        return bTime - aTime;
      });
  }, [data, filter, query]);

  return (
    <div className="space-y-6 animate-fade-in">
      <SectionHeader
        eyebrow="History"
        title="Completed Archive"
      />

      <div className="space-y-3 rounded-2xl border bg-card p-3 shadow-card">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search completed work by task, stream, project, goal, or worker..."
            className="pl-9"
          />
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                filter === item.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-background text-muted-foreground hover:border-primary/30 hover:text-foreground",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <TaskListSkeleton count={5} />
      ) : error ? (
        <ErrorState message={(error as Error).message} />
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={Archive}
          title="No completed work found"
          hint="Done and skipped tasks will stay here once they leave active views."
        />
      ) : (
        <div className="space-y-2.5">
          {tasks.map((task) => (
            <TaskCard key={task.id} task={task} />
          ))}
        </div>
      )}
    </div>
  );
}
