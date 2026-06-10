import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { createGoal, deleteGoal, fetchGoals, updateGoal, type GoalUpdatePayload } from "@/data/goals";
import { upsertGoalPlan } from "@/data/goalPlans";
import { useAuth } from "@/hooks/useAuth";
import type { GoalCapturePayload } from "@/types/forms";

export function useGoals() {
  return useQuery({ queryKey: ["goals"], queryFn: () => fetchGoals() });
}

export function useStreamGoals(streamId: string) {
  return useQuery({ queryKey: ["goals", "stream", streamId], queryFn: () => fetchGoals({ streamId }), enabled: !!streamId });
}

export function useProjectGoals(projectId: string) {
  return useQuery({ queryKey: ["goals", "project", projectId], queryFn: () => fetchGoals({ projectId }), enabled: !!projectId });
}

export function useCreateGoal() {
  const qc = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (payload: GoalCapturePayload) => {
      if (!user) throw new Error("You must be signed in to create a goal.");
      const goal = await createGoal(user.id, payload);
      if (payload.planMd?.trim()) {
        await upsertGoalPlan(user.id, goal.id, payload.planMd.trim(), "Created from Orbit Brain draft");
      }
      return goal;
    },
    onSuccess: (_goal, payload) => {
      qc.invalidateQueries({ queryKey: ["goals"] });
      qc.invalidateQueries({ queryKey: ["goalPlan"] });
      if (payload.streamId) qc.invalidateQueries({ queryKey: ["goals", "stream", payload.streamId] });
      if (payload.projectId) qc.invalidateQueries({ queryKey: ["goals", "project", payload.projectId] });
    },
  });
}

export function useUpdateGoal() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({ goalId, payload }: { goalId: string; payload: GoalUpdatePayload }) =>
      updateGoal(goalId, payload),
    onSuccess: (goal) => {
      qc.invalidateQueries({ queryKey: ["goals"] });
      if (goal.streamId) qc.invalidateQueries({ queryKey: ["goals", "stream", goal.streamId] });
      if (goal.projectId) qc.invalidateQueries({ queryKey: ["goals", "project", goal.projectId] });
    },
  });
}

export function useDeleteGoal() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({ goalId }: { goalId: string }) => deleteGoal(goalId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["goals"] });
      qc.invalidateQueries({ queryKey: ["goalPlan"] });
      qc.invalidateQueries({ queryKey: ["tasks"] });
      qc.invalidateQueries({ queryKey: ["projects"] });
    },
  });
}
