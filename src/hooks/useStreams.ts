import { useQuery } from "@tanstack/react-query";

import { fetchStreams } from "@/data/streams";

export const streamKeys = { all: ["streams"] as const };

export function useStreams(filter?: { areaKind?: "work" | "personal" }) {
  const areaKind = filter?.areaKind;
  return useQuery({
    queryKey: ["streams", areaKind ?? "all"],
    queryFn: () => fetchStreams(filter),
  });
}
