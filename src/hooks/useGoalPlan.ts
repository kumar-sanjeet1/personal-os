import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { fetchGoalPlan, fetchGoalPlanRevisions, upsertGoalPlan } from "@/data/goalPlans";
import { useAuth } from "@/hooks/useAuth";
import { useWorkspaceOwnerId } from "@/hooks/useOrbitSession";

export function useGoalPlan(goalId: string) {
  return useQuery({
    queryKey: ["goalPlan", goalId],
    queryFn: () => fetchGoalPlan(goalId),
    enabled: !!goalId,
  });
}

export function useGoalPlanRevisions(goalId: string) {
  return useQuery({
    queryKey: ["goalPlan", "revisions", goalId],
    queryFn: () => fetchGoalPlanRevisions(goalId),
    enabled: !!goalId,
  });
}

export function useUpsertGoalPlan(goalId: string) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const session = useWorkspaceOwnerId();

  return useMutation({
    mutationFn: ({ contentMd, note }: { contentMd: string; note?: string | null }) => {
      if (!user) throw new Error("You must be signed in to save a goal plan.");
      return upsertGoalPlan(user.id, goalId, contentMd, note, "pwa", {
        actorUserId: session.currentUserId,
        actorName: session.displayName,
        actorRole: session.role,
        actorSource: "pwa",
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["goalPlan", goalId] });
      qc.invalidateQueries({ queryKey: ["goalPlan", "revisions", goalId] });
    },
  });
}
