import { useQuery } from "@tanstack/react-query";

import { fetchProjects } from "@/data/projects";

export function useProjects(streamId?: string) {
  return useQuery({
    queryKey: ["projects", streamId ?? "all"],
    queryFn: () => fetchProjects(streamId),
  });
}
