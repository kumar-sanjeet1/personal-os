import { Check } from "lucide-react";

import type { Habit } from "@/types/domain";
import type { HabitLogRow } from "@/types/database";
import { cn } from "@/lib/utils";
import { useHabitLogs, useLogHabit } from "@/hooks/useHabits";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";

const WEEKDAY_INITIALS = ["S", "M", "T", "W", "T", "F", "S"];

/** Last 7 calendar dates (today back 6 days), oldest first, as 'YYYY-MM-DD'. */
function lastSevenDays(): string[] {
  const days: string[] = [];
  const today = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    days.push(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
    );
  }
  return days;
}

function squareClass(status: HabitLogRow["status"] | null): string {
  switch (status) {
    case "done":
      return "bg-orbit-done text-white";
    case "skipped":
      return "bg-amber-100 text-amber-800";
    case "missed":
      return "bg-red-100 text-orbit-urgent";
    default:
      return "bg-secondary border text-muted-foreground";
  }
}

export function HabitCard({ habit }: { habit: Habit }) {
  const { data: logs, isLoading } = useHabitLogs(habit.id);
  const logHabit = useLogHabit();

  const days = lastSevenDays();

  function handleLogToday() {
    logHabit.mutate(
      { habitId: habit.id, status: "done" },
      { onSuccess: () => toast.success("Logged.") },
    );
  }

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
        <CardTitle className="text-sm font-semibold tracking-tight">{habit.title}</CardTitle>
        {habit.category && <Badge variant="neutral">{habit.category}</Badge>}
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading ? (
          <Skeleton className="h-9 w-full rounded-xl" />
        ) : (
          <div className="grid grid-cols-7 gap-1.5">
            {days.map((date, i) => {
              const log = logs?.find((l) => l.log_date === date);
              return (
                <div
                  key={date}
                  className={cn(
                    "flex aspect-square items-center justify-center rounded-lg text-[11px] font-semibold",
                    squareClass(log?.status ?? null),
                  )}
                  title={date}
                  aria-label={`${date}: ${log?.status ?? "no log"}`}
                >
                  {WEEKDAY_INITIALS[new Date(`${date}T00:00:00`).getDay()] ?? WEEKDAY_INITIALS[i]}
                </div>
              );
            })}
          </div>
        )}

        <Button
          size="sm"
          onClick={handleLogToday}
          disabled={logHabit.isPending}
          className="w-full"
        >
          <Check className="h-4 w-4" aria-hidden />
          {logHabit.isPending ? "Logging…" : "Log today"}
        </Button>
      </CardContent>
    </Card>
  );
}
