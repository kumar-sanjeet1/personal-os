import { useQuery } from "@tanstack/react-query";
import { fetchProjectActivity } from "@/data/activity";

export function useProjectActivity(projectId: string) {
  return useQuery({
    queryKey: ["activity", "project", projectId],
    queryFn: () => fetchProjectActivity(projectId),
    enabled: !!projectId,
  });
}
