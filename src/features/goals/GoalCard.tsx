import { CalendarClock, Target } from "lucide-react";
import { Link } from "react-router-dom";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { ContextBrainButton } from "@/features/assistant/ContextBrainButton";
import { formatDue } from "@/lib/dateUtils";
import type { Goal } from "@/types/domain";

function indicatorClass(progress: number): string {
  if (progress >= 70) return "bg-orbit-done";
  if (progress >= 30) return "bg-primary";
  return "bg-amber-500";
}

export function GoalCard({ goal }: { goal: Goal }) {
  const progress = Math.max(0, Math.min(100, Math.round(goal.progress)));
  const isWork = goal.area === "Work";

  const hasMetric = goal.targetValue != null;
  const current = goal.currentValue ?? 0;
  const metricLabel = goal.metric ? ` ${goal.metric}` : "";

  return (
    <div className="relative">
    <Link to={`/goals/${goal.publicId}`} className="block rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1">
    <Card className="flex flex-col pr-10 transition-shadow hover:shadow-md">
      <CardContent className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex min-w-0 items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-2">
            <Target className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            <div className="min-w-0">
              <div className="font-mono text-[10px] font-semibold tracking-wide text-muted-foreground">{goal.publicId}</div>
              <h3 className="break-words text-sm font-semibold leading-snug tracking-tight text-foreground">
                {goal.title}
              </h3>
            </div>
          </div>
          <Badge variant={goal.status === "completed" ? "success" : isWork ? "primary" : "neutral"}>
            {goal.status === "completed" ? "Completed" : isWork ? "Work" : "Personal"}
          </Badge>
        </div>

        <div className="space-y-1.5">
          <Progress value={progress} indicatorClassName={indicatorClass(progress)} />
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">
              {hasMetric ? `${current} / ${goal.targetValue}${metricLabel}` : goal.progressMode === "task" ? `${goal.rollup.completed} / ${goal.rollup.included} tasks` : "No target set"}
            </span>
            <span className="text-xs font-bold tabular-nums text-foreground">{progress}%</span>
          </div>
        </div>

        {goal.progressMode === "metric" && goal.rollup.included > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
            <span>{goal.rollup.completed}/{goal.rollup.included} linked tasks done</span>
            {goal.rollup.blocked > 0 && <Badge variant="warning">{goal.rollup.blocked} blocked</Badge>}
          </div>
        )}
        {goal.rollup.health === "ready" && <Badge variant="success" className="w-fit">Ready to complete</Badge>}

        {(goal.targetDate || goal.tags.length > 0) && (
          <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
            {goal.targetDate && (
              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                <CalendarClock className="h-3.5 w-3.5" aria-hidden />
                {formatDue(goal.targetDate)}
              </span>
            )}
            {goal.tags.map((tag) => (
              <Badge key={tag} variant="neutral" className="text-[10px]">
                {tag}
              </Badge>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
    </Link>
    <ContextBrainButton
      compact
      reference={{
        kind: "goal",
        id: goal.id,
        name: goal.title,
        area: isWork ? "work" : "personal",
        streamId: goal.streamId,
        projectId: goal.projectId,
      }}
      className="absolute right-3 top-3"
    />
    </div>
  );
}
