import { Link, useParams } from "react-router-dom";

import { useProjects } from "@/hooks/useProjects";
import { useTasks } from "@/hooks/useTasks";
import { useProjectGoals } from "@/hooks/useGoals";
import { useProjectActivity } from "@/hooks/useProjectActivity";
import { formatDue } from "@/lib/dateUtils";
import { EmptyState } from "@/components/shared/EmptyState";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { TaskCard } from "@/components/shared/TaskCard";
import { TaskListSkeleton } from "@/components/shared/TaskCardSkeleton";
import { ContextBrainButton } from "@/features/assistant/ContextBrainButton";
import { ScopedCaptureBar } from "@/features/area/ScopedCaptureBar";
import { StatStrip } from "@/features/area/StatStrip";
import { GoalProgressRow } from "@/features/area/GoalProgressRow";
import { ActivityTimeline } from "@/features/area/ActivityTimeline";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import type { Task } from "@/types/domain";

const ACTIVE_STATUSES = ["todo", "progress", "review", "blocked"] as const;
const PREVIOUS_STATUSES = ["done", "skipped"] as const;

const PRIORITY_ORDER: Record<Task["priority"], number> = {
  High: 0,
  Medium: 1,
  Low: 2,
};

export function ProjectDetail({ area }: { area: "work" | "personal" }) {
  const { streamId, projectId } = useParams();
  const base = area === "work" ? "/work" : "/personal";

  const { data: projects, isLoading: projectsLoading } = useProjects(streamId);
  const { data: tasks, isLoading: tasksLoading } = useTasks({ projectId: projectId! });
  const { data: projectGoals } = useProjectGoals(projectId!);
  const { data: activity } = useProjectActivity(projectId!);

  const isLoading = projectsLoading || tasksLoading;

  if (isLoading) return <TaskListSkeleton count={5} />;

  const project = projects?.find((p) => p.id === projectId);

  if (!project) {
    return (
      <EmptyState
        title="Project not found"
        hint="This project doesn't exist or you don't have access."
        action={
          <Link
            to={`${base}/${streamId}`}
            className="text-sm text-orbit-primary hover:underline"
          >
            ← Back to stream
          </Link>
        }
      />
    );
  }

  // Split tasks by status
  const active = (tasks ?? []).filter((t) =>
    (ACTIVE_STATUSES as readonly string[]).includes(t.status),
  );
  const previous = (tasks ?? []).filter((t) =>
    (PREVIOUS_STATUSES as readonly string[]).includes(t.status),
  );

  // Progress = mean of project goals' progress (0 if none)
  const goals = projectGoals ?? [];
  const progress =
    goals.length > 0
      ? Math.round(goals.reduce((sum, g) => sum + g.progress, 0) / goals.length)
      : 0;

  // Velocity = count of previous tasks whose dueAt is within the last 7 days
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const velocity =
    previous.length > 0 &&
    previous.some((t) => t.dueAt != null)
      ? previous.filter((t) => {
          if (!t.dueAt) return false;
          const ts = new Date(t.dueAt).getTime();
          return !Number.isNaN(ts) && ts >= sevenDaysAgo;
        }).length
      : previous.length;

  // Next action = highest-priority active task
  const nextAction =
    active.length > 0
      ? [...active].sort(
          (a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority],
        )[0]
      : null;

  const healthVariant =
    project.health === "on_track" ? "success" : "warning";
  const reference = {
    kind: "project" as const,
    id: project.id,
    name: project.name,
    area,
    streamId: project.streamId,
    projectId: project.id,
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Back link */}
      <Link
        to={`${base}/${streamId}`}
        className="text-sm text-muted-foreground hover:text-foreground transition-colors"
      >
        ← back
      </Link>

      {/* Project card */}
      <Card>
        <CardContent className="pt-4 space-y-1.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-semibold tracking-tight text-foreground">
                  {project.name}
                </h1>
                {project.health && (
                  <Badge variant={healthVariant}>{project.health}</Badge>
                )}
              </div>
            </div>
            <ContextBrainButton reference={reference} />
          </div>
          {project.objective && (
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">Objective:</span>{" "}
              {project.objective}
            </p>
          )}
          {project.currentFocus && (
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">Focus:</span>{" "}
              {project.currentFocus}
            </p>
          )}
          {project.targetDate && (
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">Target:</span>{" "}
              {formatDue(project.targetDate)}
            </p>
          )}
        </CardContent>
      </Card>

      <ScopedCaptureBar
        reference={reference}
        area={area === "work" ? "Work" : "Personal"}
        streamId={project.streamId}
        projectId={project.id}
        placeholder={`Add task to ${project.name}…`}
      />

      {/* Stat strip */}
      <StatStrip
        progress={progress}
        active={active.length}
        done={previous.length}
        velocity={velocity}
      />

      {/* Pinned next action */}
      {nextAction && (
        <div>
          <SectionHeader title="Next" />
          <TaskCard task={nextAction} />
        </div>
      )}

      {/* Running goals */}
      {goals.length > 0 && (
        <div>
          <SectionHeader title="Running goals" />
          <div className="space-y-3">
            {goals.map((goal) => (
              <GoalProgressRow key={goal.id} goal={goal} />
            ))}
          </div>
        </div>
      )}

      {/* Active tasks */}
      <div>
        <SectionHeader title={`Active (${active.length})`} />
        {active.length > 0 ? (
          <div className="space-y-2.5">
            {active.map((task) => (
              <TaskCard key={task.id} task={task} />
            ))}
          </div>
        ) : (
          <EmptyState title="No active tasks" hint="All caught up!" />
        )}
      </div>

      {/* Previous tasks (collapsible) */}
      {previous.length > 0 && (
        <Accordion type="single" collapsible>
          <AccordionItem value="previous">
            <AccordionTrigger>Previous ({previous.length})</AccordionTrigger>
            <AccordionContent>
              <div className="space-y-2.5">
                {previous.map((task) => (
                  <TaskCard key={task.id} task={task} />
                ))}
              </div>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      )}

      {/* Activity timeline */}
      <div>
        <SectionHeader title="Activity" />
        <ActivityTimeline items={activity ?? []} />
      </div>
    </div>
  );
}
