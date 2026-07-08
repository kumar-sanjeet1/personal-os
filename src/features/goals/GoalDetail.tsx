import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { AlertCircle, CheckCircle2, CircleDot, ShieldAlert } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { useDeleteGoal, useGoals } from "@/hooks/useGoals";
import { useGoalPlan, useGoalPlanRevisions, useUpsertGoalPlan } from "@/hooks/useGoalPlan";
import { useTasks } from "@/hooks/useTasks";
import { Markdown } from "@/components/shared/Markdown";
import { EmptyState } from "@/components/shared/EmptyState";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { ProgressRing } from "@/components/shared/ProgressRing";
import { TaskCard } from "@/components/shared/TaskCard";
import { TaskListSkeleton } from "@/components/shared/TaskCardSkeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { ContextBrainButton } from "@/features/assistant/ContextBrainButton";
import { ScopedCaptureBar } from "@/features/area/ScopedCaptureBar";
import { formatDue, isOverdue } from "@/lib/dateUtils";
import { attributionLabel } from "@/lib/actor";
import { isActiveTask, isPreviousTask, sortByUrgency } from "@/lib/commandCenter";
import { cn } from "@/lib/utils";

function sourceBadgeLabel(source: string): string {
  if (source === "pwa") return "You";
  if (source === "pwa_chat") return "Chat";
  if (source === "mcp") return "AI";
  return source;
}

function GoalTaskStat({
  icon: Icon,
  label,
  value,
  urgent = false,
}: {
  icon: LucideIcon;
  label: string;
  value: number;
  urgent?: boolean;
}) {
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

export function GoalDetail() {
  const { goalId } = useParams();
  const navigate = useNavigate();
  const { data: goals, isLoading: goalsLoading } = useGoals();

  const goal = goals?.find((g) => g.id === goalId);

  const { data: plan } = useGoalPlan(goalId!);
  const { data: revisions } = useGoalPlanRevisions(goalId!);
  const { data: linkedTasks, isLoading: tasksLoading } = useTasks({ goalId: goalId! });
  const upsert = useUpsertGoalPlan(goalId!);
  const deleteGoal = useDeleteGoal();

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [expandedRevisions, setExpandedRevisions] = useState<Record<string, boolean>>({});

  if (goalsLoading) {
    return (
      <div className="space-y-6 animate-fade-in">
        <Link
          to="/goals"
          className="text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          ← Goals
        </Link>
        <div className="h-32 rounded-2xl bg-muted/30 animate-pulse" />
      </div>
    );
  }

  if (!goal) {
    return (
      <EmptyState
        title="Goal not found"
        hint="This goal doesn't exist or you don't have access."
        action={
          <Link to="/goals" className="text-sm text-orbit-primary hover:underline">
            ← Goals
          </Link>
        }
      />
    );
  }

  const isWork = goal.area === "Work";
  const hasMetric = goal.targetValue != null;
  const current = goal.currentValue ?? 0;
  const goalTasks = linkedTasks ?? [];
  const activeTasks = sortByUrgency(goalTasks.filter(isActiveTask));
  const previousTasks = goalTasks
    .filter(isPreviousTask)
    .sort((a, b) => {
      const aTime = a.dueAt ? new Date(a.dueAt).getTime() : 0;
      const bTime = b.dueAt ? new Date(b.dueAt).getTime() : 0;
      return bTime - aTime;
    });
  const overdueCount = activeTasks.filter((task) => isOverdue(task.dueAt)).length;
  const blockedCount = activeTasks.filter((task) => task.status === "blocked").length;

  function handleEditOpen() {
    setDraft(plan?.contentMd ?? "");
    setEditing(true);
  }

  async function handleSave() {
    await upsert.mutateAsync({ contentMd: draft });
    setEditing(false);
  }

  async function handleDelete() {
    if (!goal) return;
    const ok = window.confirm(
      `Delete "${goal.title}"?\n\nLinked tasks and milestones will stay in Orbit, but they will be unlinked from this goal.`,
    );
    if (!ok) return;
    try {
      await deleteGoal.mutateAsync({ goalId: goal.id });
      toast.success("Goal deleted. Linked tasks were preserved.");
      navigate("/goals");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't delete the goal.");
    }
  }

  function toggleRevision(id: string) {
    setExpandedRevisions((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  const sortedRevisions = revisions
    ? [...revisions].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      )
    : [];

  const editButton = (
    <Button variant="outline" size="sm" onClick={handleEditOpen}>
      Edit
    </Button>
  );

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Back link */}
      <Link
        to="/goals"
        className="text-sm text-muted-foreground hover:text-foreground transition-colors"
      >
        ← Goals
      </Link>

      {/* Header card */}
      <Card>
        <CardContent className="pt-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg font-semibold tracking-tight text-foreground">
                  {goal.title}
                </h1>
                <Badge variant={isWork ? "primary" : "neutral"}>
                  {isWork ? "Work" : "Personal"}
                </Badge>
              </div>
              {hasMetric && (
                <p className="text-sm text-muted-foreground">
                  <span className="font-medium text-foreground">{goal.metric ?? "Progress"}:</span>{" "}
                  {current} → {goal.targetValue}
                </p>
              )}
              {goal.targetDate && (
                <p className="text-sm text-muted-foreground">
                  <span className="font-medium text-foreground">Target:</span>{" "}
                  {formatDue(goal.targetDate)}
                </p>
              )}
            </div>
            <div className="shrink-0">
              <ProgressRing value={goal.progress} size={52} stroke={5} />
            </div>
            <div className="flex shrink-0 flex-col gap-2">
              <ContextBrainButton
                reference={{
                  kind: "goal",
                  id: goal.id,
                  name: goal.title,
                  area: isWork ? "work" : "personal",
                  streamId: goal.streamId,
                  projectId: goal.projectId,
                }}
                label="Ask Brain"
              />
              <Button
                variant="outline"
                size="sm"
                onClick={handleDelete}
                disabled={deleteGoal.isPending}
                className="border-destructive/25 text-orbit-urgent hover:bg-red-50"
              >
                {deleteGoal.isPending ? "Deleting…" : "Delete"}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <ScopedCaptureBar
        reference={{
          kind: "goal",
          id: goal.id,
          name: goal.title,
          area: isWork ? "work" : "personal",
          streamId: goal.streamId,
          projectId: goal.projectId,
        }}
        area={isWork ? "Work" : "Personal"}
        streamId={goal.streamId}
        projectId={goal.projectId}
        goalId={goal.id}
        placeholder={`Add task for ${goal.title}…`}
      />

      {/* Plan section */}
      <div>
        <SectionHeader title="Plan" action={!editing ? editButton : undefined} />

        {!editing ? (
          plan?.contentMd ? (
            <Card>
              <CardContent className="pt-4">
                <Markdown content={plan.contentMd} />
              </CardContent>
            </Card>
          ) : (
            <EmptyState
              title="No plan yet"
              hint="Add a plan to describe how you'll reach this goal."
              action={editButton}
            />
          )
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* Editor */}
              <div className="space-y-1">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  Edit
                </p>
                <Textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  className="min-h-64 font-mono text-xs"
                  placeholder="Write your plan in Markdown…"
                />
              </div>
              {/* Live preview */}
              <div className="space-y-1">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  Preview
                </p>
                <div className="min-h-64 rounded-xl border border-input bg-card px-3 py-2 overflow-auto">
                  {draft ? (
                    <Markdown content={draft} />
                  ) : (
                    <p className="text-xs text-muted-foreground italic">Nothing to preview yet.</p>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button onClick={handleSave} disabled={upsert.isPending} size="sm">
                {upsert.isPending ? "Saving…" : "Save"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setEditing(false)}
                disabled={upsert.isPending}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
      </div>

      <div>
        <SectionHeader title="Attached Tasks" />

        <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <GoalTaskStat icon={CircleDot} label="Active" value={activeTasks.length} />
          <GoalTaskStat icon={ShieldAlert} label="Blocked" value={blockedCount} urgent />
          <GoalTaskStat icon={AlertCircle} label="Overdue" value={overdueCount} urgent />
          <GoalTaskStat icon={CheckCircle2} label="Done / skipped" value={previousTasks.length} />
        </div>

        {tasksLoading ? (
          <TaskListSkeleton count={3} />
        ) : activeTasks.length > 0 ? (
          <div className="space-y-2.5">
            {activeTasks.map((task) => (
              <TaskCard key={task.id} task={task} />
            ))}
          </div>
        ) : (
          <EmptyState
            title="No active tasks attached"
            hint="Add the next step here so this goal has visible execution."
          />
        )}

        {!tasksLoading && previousTasks.length > 0 && (
          <div className="mt-3">
            <Accordion type="single" collapsible>
              <AccordionItem value="previous">
                <AccordionTrigger>Completed / skipped ({previousTasks.length})</AccordionTrigger>
                <AccordionContent>
                  <div className="space-y-2.5">
                    {previousTasks.map((task) => (
                      <TaskCard key={task.id} task={task} />
                    ))}
                  </div>
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </div>
        )}
      </div>

      {/* History section */}
      {sortedRevisions.length > 0 && (
        <div>
          <SectionHeader title="History" />
          <div className="space-y-2">
            {sortedRevisions.map((rev) => (
              <Card key={rev.id}>
                <CardContent className="pt-3 pb-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs text-muted-foreground">
                        {new Date(rev.createdAt).toLocaleString(undefined, {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </span>
                      <Badge variant="neutral" className="text-[10px]">
                        {sourceBadgeLabel(rev.source)}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {attributionLabel(rev, rev.source)}
                      </span>
                      {rev.note && (
                        <span className="text-xs text-muted-foreground italic">{rev.note}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleRevision(rev.id)}
                      className="text-xs text-orbit-primary hover:underline shrink-0"
                    >
                      {expandedRevisions[rev.id] ? "Hide" : "Show"}
                    </button>
                  </div>
                  {expandedRevisions[rev.id] && (
                    <div className="pt-1 border-t border-border">
                      <Markdown content={rev.contentMd} />
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
