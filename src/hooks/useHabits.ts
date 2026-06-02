import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { fetchHabits, fetchHabitLogs, logHabit, type HabitLogStatus } from "@/data/habits";
import { useAuth } from "@/hooks/useAuth";

export function useHabits() {
  return useQuery({ queryKey: ["habits"], queryFn: fetchHabits });
}

export function useHabitLogs(habitId: string | null | undefined) {
  return useQuery({
    queryKey: ["habit_logs", habitId ?? ""],
    queryFn: () => fetchHabitLogs(habitId as string),
    enabled: !!habitId,
  });
}

export function useLogHabit() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: ({ habitId, status, note }: { habitId: string; status: HabitLogStatus; note?: string }) => {
      if (!user) throw new Error("You must be signed in to log a habit.");
      return logHabit(user.id, habitId, status, note);
    },
    onSuccess: (_data, { habitId }) => {
      qc.invalidateQueries({ queryKey: ["habit_logs", habitId] });
      qc.invalidateQueries({ queryKey: ["habits"] });
    },
  });
}
