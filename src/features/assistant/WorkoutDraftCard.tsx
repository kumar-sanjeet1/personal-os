import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, Dumbbell, X } from "lucide-react";
import { toast } from "sonner";

import type { WorkoutDraft } from "@/types/assistant";
import type { WorkoutPayload } from "@/types/forms";
import { useLogWorkout } from "@/hooks/useWorkouts";
import { useUiStore } from "@/store/uiStore";
import { Badge } from "@/components/ui/badge";
import { DraftCard, ResolvedCard } from "@/features/assistant/DraftCard";

/** "35 kg × 8, 8, 6" when one weight, else per-set "35×8  37.5×6". */
function setsLabel(sets: WorkoutDraft["entries"][number]["sets"]): string {
  if (sets.length === 0) return "—";
  const weights = [...new Set(sets.map((s) => s.weightKg))];
  if (weights.length === 1) return `${weights[0]} kg × ${sets.map((s) => s.reps).join(", ")}`;
  return sets.map((s) => `${s.weightKg}×${s.reps}`).join("  ");
}

export function WorkoutDraftCard({ draft }: { draft: WorkoutDraft }) {
  const log = useLogWorkout();
  const navigate = useNavigate();
  const closeAssistant = useUiStore((s) => s.closeAssistant);
  const [state, setState] = useState<"draft" | "committed" | "dismissed">("draft");

  const entries = draft.entries.filter((e) => e.exerciseName.trim() && e.sets.length > 0);
  const totalSets = entries.reduce((n, e) => n + e.sets.length, 0);

  async function confirm() {
    if (entries.length === 0) {
      toast.error("Nothing to log in this workout.");
      return;
    }
    const payload: WorkoutPayload = {
      date: draft.date ?? undefined,
      category: draft.category?.trim() || null,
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

  function open() {
    closeAssistant();
    navigate("/personal");
  }

  if (state === "committed") {
    return (
      <ResolvedCard
        icon={Check}
        tone="done"
        accent="teal"
        label={`Workout logged · ${entries.length} exercise${entries.length === 1 ? "" : "s"}`}
        onOpen={open}
        openLabel="View in Gym"
      />
    );
  }
  if (state === "dismissed") {
    return <ResolvedCard icon={X} tone="muted" label="Workout draft discarded" />;
  }

  return (
    <DraftCard
      accent="teal"
      icon={Dumbbell}
      label="Workout"
      headerMeta={
        <span className="text-[10px] font-medium text-teal-700">
          {entries.length} ex · {totalSets} sets
        </span>
      }
      onDiscard={() => setState("dismissed")}
      onConfirm={confirm}
      confirmLabel="Confirm & log"
      pending={log.isPending}
    >
      {draft.category && (
        <Badge variant="neutral" className="bg-teal-50 text-teal-700">
          {draft.category}
        </Badge>
      )}
      <div className="space-y-1.5">
        {entries.map((e, i) => (
          <div key={i} className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-medium text-foreground">
              {e.exerciseName}
              {e.muscleGroup && (
                <span className="ml-1.5 text-xs font-normal text-muted-foreground">{e.muscleGroup}</span>
              )}
            </span>
            <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{setsLabel(e.sets)}</span>
          </div>
        ))}
      </div>
      {draft.notes && <p className="text-xs italic text-muted-foreground">{draft.notes}</p>}
    </DraftCard>
  );
}
