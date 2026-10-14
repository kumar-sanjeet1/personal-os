import { useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { Sheet, SheetContent } from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useExercises, useLogWorkout } from "@/hooks/useWorkouts";
import type { WorkoutPayload } from "@/types/forms";

type DraftSet = { weight: string; reps: string };
type DraftEntry = { name: string; muscleGroup: string; sets: DraftSet[] };

function emptyEntry(): DraftEntry {
  return { name: "", muscleGroup: "", sets: [{ weight: "", reps: "" }] };
}

export function LogWorkoutSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { data: exercises } = useExercises();
  const logWorkout = useLogWorkout();

  const [category, setCategory] = useState("");
  const [entries, setEntries] = useState<DraftEntry[]>([emptyEntry()]);

  function reset() {
    setCategory("");
    setEntries([emptyEntry()]);
  }

  function patchEntry(idx: number, patch: Partial<DraftEntry>) {
    setEntries((prev) => prev.map((e, i) => (i === idx ? { ...e, ...patch } : e)));
  }
  function patchSet(ei: number, si: number, patch: Partial<DraftSet>) {
    setEntries((prev) =>
      prev.map((e, i) =>
        i === ei ? { ...e, sets: e.sets.map((s, j) => (j === si ? { ...s, ...patch } : s)) } : e,
      ),
    );
  }

  function onName(idx: number, name: string) {
    // Auto-fill the muscle group from a known exercise.
    const match = exercises?.find((x) => x.name.toLowerCase() === name.trim().toLowerCase());
    patchEntry(idx, { name, muscleGroup: match?.muscleGroup ?? entries[idx].muscleGroup });
  }

  async function handleSave() {
    const payloadEntries: WorkoutPayload["entries"] = entries
      .map((e) => ({
        exerciseName: e.name.trim(),
        muscleGroup: e.muscleGroup.trim() || null,
        sets: e.sets
          .map((s) => ({ weightKg: Number(s.weight), reps: Number(s.reps) }))
          .filter((s) => Number.isFinite(s.weightKg) && Number.isFinite(s.reps) && s.reps > 0),
      }))
      .filter((e) => e.exerciseName && e.sets.length > 0);

    if (payloadEntries.length === 0) {
      toast.error("Add at least one exercise with a weight and reps.");
      return;
    }

    try {
      await logWorkout.mutateAsync({ category: category.trim() || null, entries: payloadEntries });
      toast.success("Workout logged. Progression updated.");
      reset();
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to log workout.");
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="max-h-[92svh] p-0"
        accessibleTitle="Log workout"
        accessibleDescription="Record exercises, sets, repetitions, and weights for this workout."
        hideClose
        swipeToClose
        onSwipeClose={() => onOpenChange(false)}
      >
        <div className="flex items-center justify-between border-b px-5 py-4">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Gym
            </div>
            <h2 className="text-base font-semibold text-foreground">Log workout</h2>
          </div>
          <Button variant="ghost" size="icon" onClick={() => onOpenChange(false)} aria-label="Close">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <ScrollArea className="max-h-[calc(92svh-8rem)]">
          <datalist id="exercise-options">
            {exercises?.map((x) => <option key={x.id} value={x.name} />)}
          </datalist>

          <div className="space-y-4 px-5 py-4">
            <div className="space-y-1.5">
              <Label htmlFor="wo-category">Session</Label>
              <Input
                id="wo-category"
                placeholder="Push, Legs, Pull…"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
            </div>

            {entries.map((entry, ei) => (
              <div key={ei} className="space-y-3 rounded-2xl border bg-secondary/20 p-3">
                <div className="flex items-end gap-2">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <Label htmlFor={`ex-${ei}`}>Exercise</Label>
                    <Input
                      id={`ex-${ei}`}
                      list="exercise-options"
                      placeholder="Bench Press"
                      value={entry.name}
                      onChange={(e) => onName(ei, e.target.value)}
                    />
                  </div>
                  <div className="w-28 space-y-1.5">
                    <Label htmlFor={`mg-${ei}`}>Muscle</Label>
                    <Input
                      id={`mg-${ei}`}
                      placeholder="Chest"
                      value={entry.muscleGroup}
                      onChange={(e) => patchEntry(ei, { muscleGroup: e.target.value })}
                    />
                  </div>
                  {entries.length > 1 && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setEntries((p) => p.filter((_, i) => i !== ei))}
                      aria-label="Remove exercise"
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  )}
                </div>

                <div className="space-y-2">
                  {entry.sets.map((s, si) => (
                    <div key={si} className="flex items-center gap-2">
                      <span className="w-10 shrink-0 text-xs font-medium text-muted-foreground">
                        Set {si + 1}
                      </span>
                      <Input
                        type="number"
                        inputMode="decimal"
                        placeholder="kg"
                        value={s.weight}
                        onChange={(e) => patchSet(ei, si, { weight: e.target.value })}
                        className="flex-1"
                      />
                      <span className="text-xs text-muted-foreground">×</span>
                      <Input
                        type="number"
                        inputMode="numeric"
                        placeholder="reps"
                        value={s.reps}
                        onChange={(e) => patchSet(ei, si, { reps: e.target.value })}
                        className="flex-1"
                      />
                      {entry.sets.length > 1 && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() =>
                            patchEntry(ei, { sets: entry.sets.filter((_, j) => j !== si) })
                          }
                          aria-label="Remove set"
                        >
                          <X className="h-3.5 w-3.5 text-muted-foreground" />
                        </Button>
                      )}
                    </div>
                  ))}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => patchEntry(ei, { sets: [...entry.sets, { weight: "", reps: "" }] })}
                  >
                    <Plus className="h-3.5 w-3.5" /> Add set
                  </Button>
                </div>
              </div>
            ))}

            <Button
              variant="outline"
              className="w-full"
              onClick={() => setEntries((p) => [...p, emptyEntry()])}
            >
              <Plus className="h-4 w-4" /> Add exercise
            </Button>
          </div>
        </ScrollArea>

        <div className="border-t px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <Button className="w-full" onClick={handleSave} disabled={logWorkout.isPending}>
            {logWorkout.isPending ? "Saving…" : "Save workout"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
