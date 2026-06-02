import { useQuery } from "@tanstack/react-query";

import { fetchStreams } from "@/data/streams";

export const streamKeys = { all: ["streams"] as const };

export function useStreams() {
  return useQuery({ queryKey: streamKeys.all, queryFn: fetchStreams });
}
