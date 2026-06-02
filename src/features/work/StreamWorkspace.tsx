import { ChevronLeft, FolderKanban, Briefcase } from "lucide-react";

import { useStreams } from "@/hooks/useStreams";
import { useProjects } from "@/hooks/useProjects";
import { useTasks } from "@/hooks/useTasks";
import { TaskCard } from "@/components/shared/TaskCard";
import { TaskListSkeleton } from "@/components/shared/TaskCardSkeleton";
import { EmptyState, ErrorState } from "@/components/shared/EmptyState";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { Accordion } from "@/components/ui/accordion";
import { streamAccent } from "@/lib/tokens";
import { cn } from "@/lib/utils";

import { ProjectNode } from "./ProjectNode";

export function StreamWorkspace({
  streamId,
  onBack,
}: {
  streamId: string;
  onBack: () => void;
}) {
  // Derive the stream name client-side from the already-cached streams list.
  const { data: streams } = useStreams();
  const stream = (streams ?? []).find((s) => s.id === streamId);
  const streamName = stream?.name ?? "Stream";

  const projects = useProjects(streamId);
  const tasks = useTasks({ streamId });

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <button
          type="button"
          onClick={onBack}
          className="-ml-1.5 mb-3 inline-flex items-center gap-1 rounded-full px-1.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
          All streams
        </button>
        <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          Company stream
        </div>
        <h1
          className={cn(
            "text-lg font-semibold tracking-tight",
            streamAccent(streamName),
          )}
        >
          {streamName}
        </h1>
      </div>

      <section>
        <SectionHeader eyebrow="Projects" title="Projects" />
        {projects.isLoading ? (
          <TaskListSkeleton count={3} />
        ) : projects.error ? (
          <ErrorState message={(projects.error as Error).message} />
        ) : !projects.data || projects.data.length === 0 ? (
          <EmptyState
            icon={FolderKanban}
            title="No projects in this stream"
            hint="Projects you add to this stream will appear here."
          />
        ) : (
          <Accordion type="single" collapsible className="space-y-2.5">
            {projects.data.map((p) => (
              <ProjectNode key={p.id} project={p} />
            ))}
          </Accordion>
        )}
      </section>

      <section>
        <SectionHeader eyebrow="Stream-wide" title="Stream tasks" />
        {tasks.isLoading ? (
          <TaskListSkeleton count={3} />
        ) : tasks.error ? (
          <ErrorState message={(tasks.error as Error).message} />
        ) : !tasks.data || tasks.data.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            title="No stream tasks"
            hint="Tasks scoped to the whole stream show up here."
          />
        ) : (
          <div className="space-y-2">
            {tasks.data.map((t) => (
              <TaskCard key={t.id} task={t} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
