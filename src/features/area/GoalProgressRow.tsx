import { Link } from "react-router-dom";

import { Progress } from "@/components/ui/progress";
import type { Goal } from "@/types/domain";

export function GoalProgressRow({ goal }: { goal: Goal }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <Link
          to={`/goals/${goal.id}`}
          className="text-sm font-medium text-foreground truncate hover:text-orbit-primary transition-colors"
        >
          {goal.title}
        </Link>
        <span className="shrink-0 text-xs text-muted-foreground">{goal.progress}%</span>
      </div>
      <Progress value={goal.progress} className="h-1.5" />
      {(goal.currentValue !== null || goal.targetValue !== null) && (
        <span className="text-xs text-muted-foreground">
          {goal.currentValue ?? "–"}→{goal.targetValue ?? "–"}{" "}
          {goal.metric ?? ""}
        </span>
      )}
    </div>
  );
}
