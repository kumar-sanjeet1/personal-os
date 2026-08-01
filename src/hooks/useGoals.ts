import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { createGoal, deleteGoal, fetchGoals, setGoalLifecycle, updateGoal, type GoalUpdatePayload } from "@/data/goals";
import { upsertGoalPlan } from "@/data/goalPlans";
import { useWorkspaceOwnerId } from "@/hooks/useOrbitSession";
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
  const session = useWorkspaceOwnerId();

  return useMutation({
    mutationFn: async (payload: GoalCapturePayload) => {
      const { ownerId, canWrite } = session;
      if (!ownerId) throw new Error("You must be signed in to create a goal.");
      if (!canWrite) throw new Error("You only have viewer access to this Orbit workspace.");
      const goal = await createGoal(ownerId, payload);
      if (payload.planMd?.trim()) {
        await upsertGoalPlan(ownerId, goal.id, payload.planMd.trim(), "Created from Orbit Brain draft", "pwa_chat", {
          actorUserId: session.currentUserId,
          actorName: session.displayName,
          actorRole: session.role,
          actorSource: "pwa_chat",
        });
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

export function useSetGoalLifecycle() {
  const qc = useQueryClient();
  const session = useWorkspaceOwnerId();

  return useMutation({
    mutationFn: ({ goalId, status }: { goalId: string; status: "active" | "completed" }) => {
      if (!session.ownerId || !session.currentUserId) throw new Error("You must be signed in.");
      if (session.ownerId !== session.currentUserId) throw new Error("Only the workspace owner can change goal lifecycle.");
      return setGoalLifecycle(
        session.ownerId,
        { userId: session.currentUserId, name: session.displayName, role: session.role },
        goalId,
        status,
      );
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["goals"] });
      qc.invalidateQueries({ queryKey: ["tasks"] });
    },
  });
}
