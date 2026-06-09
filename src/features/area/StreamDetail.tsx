import { Link, useParams } from "react-router-dom";

import { useStreams } from "@/hooks/useStreams";
import { useProjects } from "@/hooks/useProjects";
import { useTasks } from "@/hooks/useTasks";
import { useGoals, useStreamGoals } from "@/hooks/useGoals";
import { streamAccent } from "@/lib/tokens";
import { EmptyState } from "@/components/shared/EmptyState";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { TaskCard } from "@/components/shared/TaskCard";
import { TaskListSkeleton } from "@/components/shared/TaskCardSkeleton";
import { ContextBrainButton } from "@/features/assistant/ContextBrainButton";
import { ProjectTile } from "@/features/area/ProjectTile";
import { GoalProgressRow } from "@/features/area/GoalProgressRow";
import { GymTab } from "@/features/personal/GymTab";
import { HabitsTab } from "@/features/personal/HabitsTab";
import { LearningsTab } from "@/features/personal/LearningsTab";

const OPEN_STATUSES = ["todo", "progress", "blocked"] as const;

export function StreamDetail({ area }: { area: "work" | "personal" }) {
  const { streamId } = useParams();
  const base = area === "work" ? "/work" : "/personal";

  const { data: streams, isLoading: streamsLoading } = useStreams({ areaKind: area });
  const { data: projects, isLoading: projectsLoading } = useProjects(streamId);
  const { data: tasks, isLoading: tasksLoading } = useTasks({ streamId, status: [...OPEN_STATUSES] });
  const { data: streamGoals, isLoading: streamGoalsLoading } = useStreamGoals(streamId!);
  const { data: allGoals } = useGoals();

  if (streamsLoading) return <TaskListSkeleton count={4} />;

  const stream = streams?.find((s) => s.id === streamId);

  if (!stream) {
    return (
      <EmptyState
        title="Stream not found"
        hint="This stream doesn't exist or you don't have access."
        action={
          <Link to={base} className="text-sm text-orbit-primary hover:underline">
            ← {area === "work" ? "Work" : "Personal"}
          </Link>
        }
      />
    );
  }

  // Compute active task count per project
  function projectActiveCount(projectId: string): number {
    return (
      tasks?.filter(
        (t) =>
          t.projectId === projectId &&
          (OPEN_STATUSES as readonly string[]).includes(t.status),
      ).length ?? 0
    );
  }

  // Compute mean goal progress per project
  function projectProgress(projectId: string): number {
    const projectGoals = (allGoals ?? []).filter((g) => g.projectId === projectId);
    if (projectGoals.length === 0) return 0;
    const mean = projectGoals.reduce((sum, g) => sum + g.progress, 0) / projectGoals.length;
    return Math.round(mean);
  }

  // Stream-level goals: goals that belong to this stream but not a specific project
  const streamLevelGoals = (streamGoals ?? []).filter((g) => g.projectId == null);

  // Stream-level tasks: open tasks in this stream with no project
  const streamLevelTasks = (tasks ?? []).filter(
    (t) =>
      t.projectId == null &&
      (OPEN_STATUSES as readonly string[]).includes(t.status),
  );

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <Link
            to={base}
            className="text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            ← {area === "work" ? "Work" : "Personal"}
          </Link>
          <h1 className={`truncate text-xl font-semibold tracking-tight ${streamAccent(stream.name)}`}>
            {stream.name}
          </h1>
        </div>
        <ContextBrainButton
          reference={{
            kind: "stream",
            id: stream.id,
            name: stream.name,
            area,
            streamId: stream.id,
          }}
        />
      </div>

      {/* Projects section */}
      <div>
        <SectionHeader title="Projects" />
        {projectsLoading ? (
          <TaskListSkeleton count={2} />
        ) : projects && projects.length > 0 ? (
          <div className="grid grid-cols-2 gap-3">
            {projects.map((project) => (
              <ProjectTile
                key={project.id}
                project={project}
                activeCount={projectActiveCount(project.id)}
                progress={projectProgress(project.id)}
                to={`${base}/${streamId}/${project.id}`}
                area={area}
              />
            ))}
          </div>
        ) : (
          <EmptyState title="No projects yet" />
        )}
      </div>

      {/* Stream-level goals section */}
      {streamGoalsLoading ? (
        <div>
          <SectionHeader title="Stream Goals" />
          <TaskListSkeleton count={2} />
        </div>
      ) : streamLevelGoals.length > 0 && (
        <div>
          <SectionHeader title="Stream Goals" />
          <div className="space-y-3">
            {streamLevelGoals.map((goal) => (
              <GoalProgressRow key={goal.id} goal={goal} />
            ))}
          </div>
        </div>
      )}

      {/* Stream-level tasks section */}
      {tasksLoading ? (
        <div>
          <SectionHeader title="Stream Tasks" />
          <TaskListSkeleton count={2} />
        </div>
      ) : streamLevelTasks.length > 0 && (
        <div>
          <SectionHeader title="Stream Tasks" />
          <div className="space-y-2.5">
            {streamLevelTasks.map((task) => (
              <TaskCard key={task.id} task={task} />
            ))}
          </div>
        </div>
      )}

      {/* Personal tracker sections — re-homed from tab components */}
      {area === "personal" && stream?.name === "Health & Fitness" && (
        <section>
          <SectionHeader title="Workout" />
          <GymTab />
        </section>
      )}
      {area === "personal" && stream?.name === "Mindset & Habits" && (
        <section>
          <SectionHeader title="Habits" />
          <HabitsTab />
        </section>
      )}
      {area === "personal" && stream?.name === "Learning" && (
        <section>
          <SectionHeader title="Learnings" />
          <LearningsTab />
        </section>
      )}
    </div>
  );
}
