import { useQuery } from "@tanstack/react-query";

import { fetchNotes } from "@/data/notes";

export function useNotes(projectId?: string) {
  return useQuery({
    queryKey: ["notes", projectId ?? "all"],
    queryFn: () => fetchNotes(projectId),
  });
}
