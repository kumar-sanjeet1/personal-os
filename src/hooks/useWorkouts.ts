import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  fetchExercises,
  fetchRecentSessions,
  fetchExercisePerformances,
  logWorkout,
} from "@/data/workouts";
import type { WorkoutPayload } from "@/types/forms";
import { useAuth } from "@/hooks/useAuth";

export function useExercises() {
  return useQuery({ queryKey: ["exercises"], queryFn: fetchExercises });
}

export function useRecentSessions(limit = 8) {
  return useQuery({
    queryKey: ["workout_sessions", limit],
    queryFn: () => fetchRecentSessions(limit),
  });
}

export function useExercisePerformances() {
  return useQuery({
    queryKey: ["exercise_performances"],
    queryFn: fetchExercisePerformances,
  });
}

/** Log a workout, then refresh the rollups the Gym tab renders. */
export function useLogWorkout() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: (payload: WorkoutPayload) => {
      if (!user) throw new Error("You must be signed in to log a workout.");
      return logWorkout(user.id, payload);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["workout_sessions"] });
      qc.invalidateQueries({ queryKey: ["exercise_performances"] });
      qc.invalidateQueries({ queryKey: ["exercises"] });
    },
  });
}
