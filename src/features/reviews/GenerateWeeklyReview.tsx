import { Sparkles, Lightbulb } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { brainConfigured } from "@/lib/brain";
import { useBrainContext } from "@/features/assistant/useBrainContext";
import { useGenerateWeeklyReview } from "@/features/assistant/useBrainAi";

/** AI weekly-review generator (Phase 6E). Hidden when no Brain server is configured. */
export function GenerateWeeklyReview() {
  const context = useBrainContext();
  const gen = useGenerateWeeklyReview(context);

  if (!brainConfigured) return null;

  function generate() {
    gen.mutate(undefined, {
      onError: (err) => toast.error(err instanceof Error ? err.message : "Couldn't generate the review."),
    });
  }

  return (
    <Card className="rounded-2xl border-primary/20 bg-gradient-to-br from-blue-50/60 to-card shadow-card">
      <CardContent className="space-y-3 p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-orbit-primary">
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            AI weekly review
          </div>
          <Button size="sm" onClick={generate} disabled={gen.isPending}>
            {gen.isPending ? "Generating…" : gen.data ? "Regenerate" : "Generate"}
          </Button>
        </div>

        {gen.data ? (
          <div className="space-y-3">
            <p className="text-sm leading-relaxed text-foreground">{gen.data.summary}</p>
            {gen.data.recommendations.length > 0 && (
              <ul className="space-y-1.5">
                {gen.data.recommendations.map((r, i) => (
                  <li key={i} className="flex gap-2 text-sm text-foreground">
                    <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" aria-hidden />
                    {r}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Generate a fresh summary of your week with concrete recommendations for next week.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
