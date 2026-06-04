import { useQuery } from "@tanstack/react-query";

import { fetchGoals } from "@/data/goals";

export function useGoals() {
  return useQuery({ queryKey: ["goals"], queryFn: () => fetchGoals() });
}

export function useStreamGoals(streamId: string) {
  return useQuery({ queryKey: ["goals", "stream", streamId], queryFn: () => fetchGoals({ streamId }), enabled: !!streamId });
}

export function useProjectGoals(projectId: string) {
  return useQuery({ queryKey: ["goals", "project", projectId], queryFn: () => fetchGoals({ projectId }), enabled: !!projectId });
}
