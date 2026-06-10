import { useQuery } from "@tanstack/react-query";
import { fetchProjectActivity, fetchStreamActivity } from "@/data/activity";

export function useProjectActivity(projectId: string) {
  return useQuery({
    queryKey: ["activity", "project", projectId],
    queryFn: () => fetchProjectActivity(projectId),
    enabled: !!projectId,
  });
}

export function useStreamActivity(streamId: string) {
  return useQuery({
    queryKey: ["activity", "stream", streamId],
    queryFn: () => fetchStreamActivity(streamId),
    enabled: !!streamId,
  });
}
