/**
 * Rule-based progressive-overload suggestion. Pure and deterministic — the Gym tab
 * renders the result as a *hint* only; it is never auto-committed to a workout.
 *
 * Double-progression heuristic: when every set in the last session reached the
 * target rep count, the body has adapted → add a small load increment. Otherwise
 * hold the top weight and consolidate. Increment size depends on the muscle group:
 * larger lower-body lifts tolerate bigger jumps than upper-body isolation work.
 */
import type { SetLoad } from "@/types/domain";

const LOWER_BODY = new Set([
  "legs",
  "leg",
  "quads",
  "quadriceps",
  "hamstrings",
  "glutes",
  "calves",
  "lower",
]);

export type ProgressionSuggestion = {
  /** Suggested working weight for the next session, in kg. */
  weightKg: number;
  /** Change vs. last top weight (0 = hold). */
  delta: number;
  rationale: string;
};

function isLowerBody(muscleGroup: string | null | undefined): boolean {
  return muscleGroup ? LOWER_BODY.has(muscleGroup.trim().toLowerCase()) : false;
}

/** Round to the nearest 0.25 kg so suggestions land on real plate increments. */
function roundLoad(kg: number): number {
  return Math.round(kg * 4) / 4;
}

/**
 * Suggest the next session's working weight from the last session's sets.
 * Returns `null` when there's no usable history (no sets, or all zero-weight).
 */
export function suggestNext(
  lastSets: SetLoad[],
  muscleGroup: string | null | undefined,
  targetReps = 8,
): ProgressionSuggestion | null {
  const valid = lastSets.filter((s) => s.weightKg > 0 && s.reps > 0);
  if (valid.length === 0) return null;

  const topWeight = Math.max(...valid.map((s) => s.weightKg));
  const increment = isLowerBody(muscleGroup) ? 5 : 2.5;
  const hitAllSets = valid.every((s) => s.reps >= targetReps);

  if (hitAllSets) {
    return {
      weightKg: roundLoad(topWeight + increment),
      delta: increment,
      rationale: `Hit ${targetReps}+ reps on every set — add ${increment} kg.`,
    };
  }

  const minReps = Math.min(...valid.map((s) => s.reps));
  return {
    weightKg: roundLoad(topWeight),
    delta: 0,
    rationale: `A set dropped to ${minReps} reps — repeat ${roundLoad(topWeight)} kg until all sets clear ${targetReps}.`,
  };
}
