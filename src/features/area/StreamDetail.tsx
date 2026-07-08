import { Link, useParams } from "react-router-dom";
import { useState } from "react";
import { AlertCircle, ArrowRight, BookOpenText, CheckCircle2, CircleDot, Filter, Flame, ShieldAlert } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { useStreams } from "@/hooks/useStreams";
import { useProjects } from "@/hooks/useProjects";
import { useTasks } from "@/hooks/useTasks";
import { useGoals, useStreamGoals } from "@/hooks/useGoals";
import { useStreamActivity } from "@/hooks/useProjectActivity";
import { useStreamKnowledge } from "@/hooks/useStreamKnowledge";
import { streamAccent } from "@/lib/tokens";
import { EmptyState } from "@/components/shared/EmptyState";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { TaskCard } from "@/components/shared/TaskCard";
import { TaskListSkeleton } from "@/components/shared/TaskCardSkeleton";
import { ActivityTimeline } from "@/features/area/ActivityTimeline";
import { ContextBrainButton } from "@/features/assistant/ContextBrainButton";
import { ProjectTile } from "@/features/area/ProjectTile";
import { GoalProgressRow } from "@/features/area/GoalProgressRow";
import { ScopedCaptureBar } from "@/features/area/ScopedCaptureBar";
import { GymTab } from "@/features/personal/GymTab";
import { HabitsTab } from "@/features/personal/HabitsTab";
import { LearningsTab } from "@/features/personal/LearningsTab";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  filterTasks,
  groupProjectTasks,
  nextFocusTask,
  sortByUrgency,
  streamStats,
  type TaskFilter,
} from "@/lib/commandCenter";
import { cn } from "@/lib/utils";

const OPEN_STATUSES = ["todo", "progress", "review", "blocked"] as const;
const FILTERS: { id: TaskFilter; label: string }[] = [
  { id: "active", label: "Active" },
  { id: "due", label: "Due" },
  { id: "blocked", label: "Blocked" },
  { id: "done", label: "Done" },
  { id: "all", label: "All" },
];

function StatCard({ icon: Icon, label, value, urgent = false }: { icon: LucideIcon; label: string; value: number; urgent?: boolean }) {
  return (
    <div className={cn("rounded-2xl border bg-card p-3 shadow-card", urgent && value > 0 && "border-red-200 bg-red-50/70")}>
      <div className={cn("flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground", urgent && value > 0 && "text-orbit-urgent")}>
        <Icon className="h-3.5 w-3.5" aria-hidden />
        {label}
      </div>
      <div className="mt-1 text-xl font-semibold text-foreground">{value}</div>
    </div>
  );
}

function formatKnowledgeDate(value?: string | null) {
  if (!value) return "Not initialized";
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(value));
}

export function StreamDetail({ area }: { area: "work" | "personal" }) {
  const { streamId } = useParams();
  const base = area === "work" ? "/work" : "/personal";
  const [filter, setFilter] = useState<TaskFilter>("active");

  const { data: streams, isLoading: streamsLoading } = useStreams({ areaKind: area });
  const { data: projects, isLoading: projectsLoading } = useProjects(streamId);
  const { data: tasks, isLoading: tasksLoading } = useTasks({ streamId });
  const { data: streamGoals, isLoading: streamGoalsLoading } = useStreamGoals(streamId!);
  const { data: allGoals } = useGoals();
  const { data: activity } = useStreamActivity(streamId!);
  const { data: knowledgeBundle } = useStreamKnowledge(streamId);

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

  const reference = {
    kind: "stream" as const,
    id: stream.id,
    name: stream.name,
    area,
    streamId: stream.id,
  };

  const allStreamTasks = tasks ?? [];
  const visibleTasks = filterTasks(allStreamTasks, filter);
  const stats = streamStats(allStreamTasks);
  const nextFocus = nextFocusTask(allStreamTasks);

  // Compute active task count per project
  function projectActiveCount(projectId: string): number {
    return (
      allStreamTasks.filter(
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
  const streamLevelTasks = sortByUrgency(visibleTasks.filter((t) => t.projectId == null));
  const projectGroups = groupProjectTasks(visibleTasks, projects ?? [], allGoals ?? [], filter);
  const hasAnyVisibleTask = streamLevelTasks.length > 0 || projectGroups.length > 0;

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
        <ContextBrainButton reference={reference} />
      </div>

      <ScopedCaptureBar
        reference={reference}
        area={area === "work" ? "Work" : "Personal"}
        streamId={stream.id}
        placeholder={`Add task to ${stream.name}…`}
      />

      {area === "work" && (
        <Card className="border-primary/15 bg-blue-50/40">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <BookOpenText className="h-5 w-5" aria-hidden />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-semibold text-foreground">Stream Knowledge</h2>
                  <Badge variant="neutral">v{knowledgeBundle?.knowledge?.version ?? 0}</Badge>
                  {(knowledgeBundle?.pendingUpdates.length ?? 0) > 0 && (
                    <Badge variant="warning">{knowledgeBundle?.pendingUpdates.length} pending</Badge>
                  )}
                </div>
                <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                  {knowledgeBundle?.knowledge?.summary ||
                    "Single source of truth for stream context, constraints, decisions, and agent instructions."}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Last updated {formatKnowledgeDate(knowledgeBundle?.knowledge?.updatedAt)}
                </p>
              </div>
            </div>
            <Link
              to={`${base}/${streamId}/knowledge`}
              className="inline-flex shrink-0 items-center justify-center gap-1 rounded-2xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
            >
              Read knowledge
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <StatCard icon={CircleDot} label="Active" value={stats.active} />
        <StatCard icon={Flame} label="Today" value={stats.dueToday} />
        <StatCard icon={AlertCircle} label="Overdue" value={stats.overdue} urgent />
        <StatCard icon={ShieldAlert} label="Blocked" value={stats.blocked} urgent />
        <StatCard icon={CheckCircle2} label="Done / 7d" value={stats.completedThisWeek} />
      </div>

      {nextFocus && (
        <Card className="border-primary/20 bg-blue-50/50">
          <CardContent className="space-y-3 pt-4">
            <SectionHeader
              eyebrow="Command"
              title="Next Focus"
              action={<ContextBrainButton reference={reference} label="Ask Brain" />}
            />
            <TaskCard task={nextFocus} />
          </CardContent>
        </Card>
      )}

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

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <div className="flex items-center gap-1 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          <Filter className="h-3.5 w-3.5" aria-hidden />
          Tasks
        </div>
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilter(item.id)}
            className={cn(
              "shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
              filter === item.id
                ? "border-primary bg-primary text-primary-foreground"
                : "bg-card text-muted-foreground hover:border-primary/30 hover:text-foreground",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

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

      {!tasksLoading && projectGroups.length > 0 && (
        <div>
          <SectionHeader title="Project Tasks" />
          <div className="space-y-3">
            {projectGroups.map((group) => (
              <Card key={group.project.id}>
                <CardContent className="space-y-3 pt-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        to={`${base}/${streamId}/${group.project.id}`}
                        className="inline-flex items-center gap-1 text-sm font-semibold text-foreground hover:text-orbit-primary"
                      >
                        <span className="truncate">{group.project.name}</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                      </Link>
                      {group.project.objective && (
                        <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{group.project.objective}</p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-wrap justify-end gap-1">
                      <Badge variant="primary">{group.activeCount} active</Badge>
                      {group.overdueCount > 0 && <Badge variant="destructive">{group.overdueCount} overdue</Badge>}
                      <Badge variant="neutral">{group.progress}%</Badge>
                    </div>
                  </div>

                  {group.active.length > 0 && (
                    <div className="space-y-2.5">
                      {group.active.map((task) => (
                        <TaskCard key={task.id} task={task} />
                      ))}
                    </div>
                  )}

                  {group.previous.length > 0 && (
                    <Accordion type="single" collapsible>
                      <AccordionItem value="previous">
                        <AccordionTrigger>Done / skipped ({group.previous.length})</AccordionTrigger>
                        <AccordionContent>
                          <div className="space-y-2.5">
                            {group.previous.map((task) => (
                              <TaskCard key={task.id} task={task} />
                            ))}
                          </div>
                        </AccordionContent>
                      </AccordionItem>
                    </Accordion>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {!tasksLoading && !hasAnyVisibleTask && (
        <EmptyState title="No stream-level or project tasks yet" hint="Capture a scoped task or ask Brain to plan the next step." />
      )}

      <div>
        <SectionHeader title="Recently changed" />
        <ActivityTimeline items={activity ?? []} />
      </div>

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
