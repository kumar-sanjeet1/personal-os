import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  fetchCoachNotifications,
  runOrbitCoach,
  updateCoachNotificationStatus,
} from "@/data/coach";
import { useAuth } from "@/hooks/useAuth";
import { useWorkspaceOwnerId } from "@/hooks/useOrbitSession";

export const coachKeys = {
  all: ["coach_notifications"] as const,
  list: (status?: string) => ["coach_notifications", status ?? "active"] as const,
};

export function useCoachNotifications(
  opts: { status?: "unread" | "read" | "dismissed" | "active"; limit?: number } = {},
) {
  return useQuery({
    queryKey: coachKeys.list(opts.status),
    queryFn: () => fetchCoachNotifications(opts),
  });
}

export function useRunOrbitCoach() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { ownerId: workspaceOwnerId } = useWorkspaceOwnerId();
  return useMutation({
    mutationFn: () => {
      if (!user) throw new Error("You must be signed in to run Orbit Coach.");
      return runOrbitCoach(user.id, workspaceOwnerId ?? user.id);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: coachKeys.all });
      qc.invalidateQueries({ queryKey: ["tasks"] });
      qc.invalidateQueries({ queryKey: ["goals"] });
      qc.invalidateQueries({ queryKey: ["brain_proposals"] });
    },
  });
}

export function useUpdateCoachNotification() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: "read" | "dismissed" }) =>
      updateCoachNotificationStatus(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: coachKeys.all }),
  });
}
