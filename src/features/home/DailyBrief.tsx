import { Sparkles } from "lucide-react";

import { useReviews } from "@/hooks/useReviews";
import { useBrainContext } from "@/features/assistant/useBrainContext";
import { useDailyBrief } from "@/features/assistant/useBrainAi";
import { Markdown } from "@/components/shared/Markdown";

export function DailyBrief() {
  const context = useBrainContext();
  const ai = useDailyBrief(context);

  const { data } = useReviews({ kind: "daily", limit: 1 });
  const stored = (data?.[0]?.content as { summary?: string } | undefined)?.summary ?? null;

  // Prefer the live AI brief; fall back to the stored daily review, then a default.
  const summary =
    ai.data?.summary ??
    stored ??
    "Your day is ready. Capture what's on your mind, then work through today's plan below.";

  return (
    <div className="rounded-2xl border bg-gradient-to-br from-blue-50/70 to-card p-4 shadow-card">
      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-orbit-primary">
        <Sparkles className="h-3.5 w-3.5" aria-hidden />
        Daily brief
        {ai.isFetching && (
          <span className="font-medium normal-case text-muted-foreground">· updating…</span>
        )}
      </div>
      <Markdown content={summary} className="mt-2 text-sm leading-relaxed" />
    </div>
  );
}
