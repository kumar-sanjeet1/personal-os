import { Target } from "lucide-react";

import { useGoals } from "@/hooks/useGoals";
import { formatDue } from "@/lib/dateUtils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { TaskListSkeleton } from "@/components/shared/TaskCardSkeleton";
import { EmptyState, ErrorState } from "@/components/shared/EmptyState";

export function GoalsTab() {
  const { data, isLoading, error } = useGoals();

  if (isLoading) return <TaskListSkeleton count={3} />;
  if (error) return <ErrorState message={(error as Error).message} />;

  const personalGoals = (data ?? []).filter((g) => g.area === "Personal");

  if (personalGoals.length === 0)
    return (
      <EmptyState
        icon={Target}
        title="No personal goals"
        hint="Goals scoped to your personal area will appear here."
      />
    );

  return (
    <div className="space-y-3">
      {personalGoals.map((goal) => (
        <Card key={goal.id}>
          <CardHeader className="space-y-0 pb-2">
            <CardTitle className="text-sm font-semibold tracking-tight">{goal.title}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <Progress value={goal.progress} />
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                {goal.currentValue ?? 0}/{goal.targetValue ?? 0}
                {goal.metric ? ` ${goal.metric}` : ""}
              </span>
              <span>{formatDue(goal.targetDate)}</span>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
