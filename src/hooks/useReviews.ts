import { useQuery } from "@tanstack/react-query";

import { fetchReviews } from "@/data/reviews";

export function useReviews(opts: { kind?: "daily" | "weekly"; limit?: number } = {}) {
  return useQuery({
    queryKey: ["reviews", opts.kind ?? "all", opts.limit ?? 0],
    queryFn: () => fetchReviews(opts),
  });
}
