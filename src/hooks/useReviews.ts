import { useQuery } from "@tanstack/react-query";

import { fetchReviews } from "@/data/reviews";
import { useAuth } from "@/hooks/useAuth";

export function useReviews(opts: { kind?: "daily" | "weekly"; limit?: number } = {}) {
  const { user, loading } = useAuth();
  return useQuery({
    queryKey: ["reviews", user?.id ?? "signed-out", opts.kind ?? "all", opts.limit ?? 0],
    queryFn: () => fetchReviews(opts),
    enabled: !loading && !!user,
  });
}
