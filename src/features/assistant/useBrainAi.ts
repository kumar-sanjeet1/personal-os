import { useMutation, useQuery } from "@tanstack/react-query";

import type { BrainContext } from "@/types/assistant";
import { brainConfigured, fetchBrief, fetchWeeklyReview } from "@/lib/brain";

/**
 * AI daily brief (Phase 6E). Long staleTime — the brief only needs to change a few
 * times a day. Disabled (and silently skipped) when no Brain server is configured;
 * callers fall back to their static text.
 */
export function useDailyBrief(context: BrainContext) {
  return useQuery({
    queryKey: ["brain", "brief", context.today, context.actor?.userId ?? "anonymous"],
    queryFn: () => fetchBrief(context),
    enabled: brainConfigured,
    staleTime: 1000 * 60 * 30,
    retry: false,
  });
}

/** On-demand weekly review generation (Phase 6E). */
export function useGenerateWeeklyReview(context: BrainContext) {
  return useMutation({
    mutationFn: () => fetchWeeklyReview(context),
  });
}
