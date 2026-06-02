import { useState } from "react";
import { Dumbbell, Minus, Plus, TrendingUp } from "lucide-react";

import type { ExercisePerformance, WorkoutSession } from "@/types/domain";
import { suggestNext } from "@/lib/progression";
import { cn } from "@/lib/utils";
import { useExercisePerformances, useRecentSessions } from "@/hooks/useWorkouts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sparkline } from "@/components/shared/Sparkline";
import { TaskListSkeleton } from "@/components/shared/TaskCardSkeleton";
import { EmptyState, ErrorState } from "@/components/shared/EmptyState";
import { LogWorkoutSheet } from "@/features/personal/LogWorkoutSheet";

/** "Today" / "Yesterday" / "5 days ago" from a 'YYYY-MM-DD' date. */
function daysAgoLabel(date: string | null): string {
  if (!date) return "";
  const then = new Date(`${date}T00:00:00`);
  if (Number.isNaN(then.getTime())) return "";
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.round((today.getTime() - then.getTime()) / 86_400_000);
  if (diff <= 0) return "Today";
  if (diff === 1) return "Yesterday";
  return `${diff} days ago`;
}

/** "35 kg × 8, 8, 8" when one weight; otherwise per-set "35×8  37.5×6". */
function lastSetsLabel(perf: ExercisePerformance): string {
  if (perf.lastSets.length === 0) return "No sets logged";
  const weights = [...new Set(perf.lastSets.map((s) => s.weightKg))];
  if (weights.length === 1) {
    return `${weights[0]} kg × ${perf.lastSets.map((s) => s.reps).join(", ")}`;
  }
  return perf.lastSets.map((s) => `${s.weightKg}×${s.reps}`).join("  ");
}

function ExercisePerformanceCard({ perf }: { perf: ExercisePerformance }) {
  const suggestion = suggestNext(perf.lastSets, perf.muscleGroup);
  const improving = !!suggestion && suggestion.delta > 0;

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-3 space-y-0 pb-2">
        <div className="min-w-0">
          <CardTitle className="text-sm font-semibold tracking-tight">{perf.exerciseName}</CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Last: {lastSetsLabel(perf)}
            {perf.lastDate && <span> · {daysAgoLabel(perf.lastDate)}</span>}
          </p>
        </div>
        {perf.muscleGroup && <Badge variant="neutral">{perf.muscleGroup}</Badge>}
      </CardHeader>
      <CardContent className="space-y-3">
        {suggestion && (
          <div
            className={cn(
              "flex items-start gap-2 rounded-xl border px-3 py-2",
              improving
                ? "border-orbit-done/30 bg-emerald-50/60"
                : "border-amber-200 bg-amber-50/60",
            )}
          >
            {improving ? (
              <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-orbit-done" aria-hidden />
            ) : (
              <Minus className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
            )}
            <div className="min-w-0">
              <div className="text-sm font-semibold text-foreground">
                Next: {suggestion.weightKg} kg
                {improving && (
                  <span className="ml-1 text-xs font-medium text-orbit-done">
                    +{suggestion.delta} kg
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">{suggestion.rationale}</p>
            </div>
          </div>
        )}

        {perf.history.length >= 2 && (
          <div className="flex items-center justify-between gap-3">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Weight trend
            </span>
            <Sparkline data={perf.history} className="text-orbit-primary" />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function SessionCard({ session }: { session: WorkoutSession }) {
  // Group this session's sets by exercise for a compact summary.
  const byExercise = new Map<string, { name: string; sets: WorkoutSession["sets"] }>();
  for (const s of session.sets) {
    const e = byExercise.get(s.exerciseId) ?? { name: s.exerciseName, sets: [] };
    e.sets.push(s);
    byExercise.set(s.exerciseId, e);
  }

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-3 space-y-0 pb-2">
        <CardTitle className="text-sm font-semibold tracking-tight">
          {session.category || "Workout"}
        </CardTitle>
        <span className="text-xs text-muted-foreground">{daysAgoLabel(session.date)}</span>
      </CardHeader>
      <CardContent className="space-y-1.5">
        {[...byExercise.values()].map((ex, i) => {
          const weights = [...new Set(ex.sets.map((s) => s.weightKg))];
          const label =
            weights.length === 1
              ? `${weights[0]} kg × ${ex.sets.map((s) => s.reps).join(", ")}`
              : ex.sets.map((s) => `${s.weightKg}×${s.reps}`).join("  ");
          return (
            <div key={i} className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-medium text-foreground">{ex.name}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{label}</span>
            </div>
          );
        })}
        {session.notes && <p className="pt-1 text-xs italic text-muted-foreground">{session.notes}</p>}
      </CardContent>
    </Card>
  );
}

export function GymTab() {
  const [logOpen, setLogOpen] = useState(false);
  const perf = useExercisePerformances();
  const sessions = useRecentSessions(6);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Last time vs. suggested next — progressive overload.</p>
        <Button size="sm" onClick={() => setLogOpen(true)} className="shrink-0">
          <Plus className="h-4 w-4" /> Log
        </Button>
      </div>

      <section className="space-y-3">
        {perf.isLoading ? (
          <TaskListSkeleton count={3} />
        ) : perf.error ? (
          <ErrorState message={(perf.error as Error).message} />
        ) : !perf.data || perf.data.length === 0 ? (
          <EmptyState
            icon={Dumbbell}
            title="No lifts logged yet"
            hint="Log a workout and Orbit tracks your last weights and suggests when to go heavier."
            action={
              <Button size="sm" onClick={() => setLogOpen(true)}>
                <Plus className="h-4 w-4" /> Log workout
              </Button>
            }
          />
        ) : (
          perf.data.map((p) => <ExercisePerformanceCard key={p.exerciseId} perf={p} />)
        )}
      </section>

      {sessions.data && sessions.data.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Recent sessions
          </h3>
          {sessions.data.map((s) => (
            <SessionCard key={s.id} session={s} />
          ))}
        </section>
      )}

      <LogWorkoutSheet open={logOpen} onOpenChange={setLogOpen} />
    </div>
  );
}
