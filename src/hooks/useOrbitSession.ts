import { useQuery } from "@tanstack/react-query";

import { fetchOrbitWorkspaceSession } from "@/data/session";
import { useAuth } from "@/hooks/useAuth";

export const orbitSessionKeys = {
  current: (userId?: string) => ["orbit_session", userId ?? "signed-out"] as const,
};

export function useOrbitSession() {
  const { user } = useAuth();
  return useQuery({
    queryKey: orbitSessionKeys.current(user?.id),
    queryFn: () => fetchOrbitWorkspaceSession(user!),
    enabled: !!user,
    staleTime: 60_000,
  });
}

export function useWorkspaceOwnerId() {
  const { user } = useAuth();
  const orbit = useOrbitSession();
  return {
    ownerId: orbit.data?.workspaceOwnerId ?? user?.id ?? null,
    currentUserId: user?.id ?? null,
    displayName: orbit.data?.displayName ?? user?.email ?? "Orbit teammate",
    role: orbit.data?.role ?? "owner",
    canWrite: orbit.data?.canWrite ?? true,
    taskScope: orbit.data?.taskScope ?? "all",
    canFinalizeTasks: orbit.data?.canFinalizeTasks ?? true,
    isLoading: orbit.isLoading,
  };
}
