import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Sparkline } from "@/components/shared/Sparkline";
import type { Review } from "@/types/domain";

export function HistoryChart({ reviews }: { reviews: Review[] }) {
  // Simple cadence stand-in: a rising count trend over the most recent reviews.
  // This is a lightweight visual of activity, not a metric of review quality.
  const data = reviews
    .slice(0, 8)
    .reverse()
    .map((_, i) => i + 1);

  return (
    <Card className="rounded-2xl border bg-card shadow-card">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">Cadence</CardTitle>
      </CardHeader>
      <CardContent className="flex items-center justify-between gap-3 pt-0">
        {reviews.length < 2 ? (
          <p className="text-xs text-muted-foreground">Not enough history yet.</p>
        ) : (
          <>
            <p className="text-xs text-muted-foreground">
              {reviews.length} reviews logged
              <span className="ml-1 text-muted-foreground/70">(simple cadence view)</span>
            </p>
            <Sparkline data={data} />
          </>
        )}
      </CardContent>
    </Card>
  );
}
