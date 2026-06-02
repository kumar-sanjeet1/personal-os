import { useState } from "react";
import { Check, Dumbbell, X } from "lucide-react";
import { toast } from "sonner";

import type { WorkoutDraft } from "@/types/assistant";
import type { WorkoutPayload } from "@/types/forms";
import { useLogWorkout } from "@/hooks/useWorkouts";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { DraftShell, ResolvedState } from "@/features/assistant/DraftShell";

/** "35 kg × 8, 8, 6" when one weight, else per-set "35×8  37.5×6". */
function setsLabel(sets: WorkoutDraft["entries"][number]["sets"]): string {
  if (sets.length === 0) return "—";
  const weights = [...new Set(sets.map((s) => s.weightKg))];
  if (weights.length === 1) return `${weights[0]} kg × ${sets.map((s) => s.reps).join(", ")}`;
  return sets.map((s) => `${s.weightKg}×${s.reps}`).join("  ");
}

export function WorkoutDraftCard({ draft }: { draft: WorkoutDraft }) {
  const log = useLogWorkout();
  const [state, setState] = useState<"draft" | "committed" | "dismissed">("draft");
  const [category, setCategory] = useState(draft.category ?? "");

  const entries = draft.entries.filter((e) => e.exerciseName.trim() && e.sets.length > 0);

  async function confirm() {
    if (entries.length === 0) {
      toast.error("Nothing to log in this workout.");
      return;
    }
    const payload: WorkoutPayload = {
      date: draft.date ?? undefined,
      category: category.trim() || null,
      notes: draft.notes ?? null,
      entries: entries.map((e) => ({
        exerciseName: e.exerciseName.trim(),
        muscleGroup: e.muscleGroup ?? null,
        sets: e.sets.map((s) => ({ weightKg: s.weightKg, reps: s.reps, rpe: s.rpe ?? null })),
      })),
    };
    try {
      await log.mutateAsync(payload);
      setState("committed");
      toast.success("Workout logged. Progression updated.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't log the workout.");
    }
  }

  if (state === "committed") return <ResolvedState icon={Check} tone="done" label="Workout logged" />;
  if (state === "dismissed") return <ResolvedState icon={X} tone="muted" label="Workout draft discarded" />;

  return (
    <DraftShell icon={Dumbbell} eyebrow="Workout draft">
      <Input
        value={category}
        onChange={(e) => setCategory(e.target.value)}
        placeholder="Session (e.g. Push, Legs)"
        className="text-sm"
      />
      <div className="space-y-1.5">
        {entries.map((e, i) => (
          <div key={i} className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-medium text-foreground">
              {e.exerciseName}
              {e.muscleGroup && (
                <span className="ml-1.5 text-xs font-normal text-muted-foreground">{e.muscleGroup}</span>
              )}
            </span>
            <span className="shrink-0 text-xs text-muted-foreground">{setsLabel(e.sets)}</span>
          </div>
        ))}
      </div>
      {draft.notes && <p className="text-xs italic text-muted-foreground">{draft.notes}</p>}

      <div className="flex gap-2 pt-1">
        <Button variant="ghost" size="sm" onClick={() => setState("dismissed")} disabled={log.isPending}>
          Discard
        </Button>
        <Button size="sm" className="flex-1" onClick={confirm} disabled={log.isPending}>
          {log.isPending ? "Logging…" : "Confirm & log"}
        </Button>
      </div>
    </DraftShell>
  );
}
