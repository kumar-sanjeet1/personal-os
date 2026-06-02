import { BarChart3 } from "lucide-react";

import { EmptyState, ErrorState } from "@/components/shared/EmptyState";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { TaskListSkeleton } from "@/components/shared/TaskCardSkeleton";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { formatDue } from "@/lib/dateUtils";
import type { Review } from "@/types/domain";
import { useReviews } from "@/hooks/useReviews";

import { HistoryChart } from "@/features/reviews/HistoryChart";
import { WeeklyReviewCard } from "@/features/reviews/WeeklyReviewCard";
import { GenerateWeeklyReview } from "@/features/reviews/GenerateWeeklyReview";

function reviewSummary(review: Review): string {
  return (review.content as { summary?: string }).summary ?? "Saved review";
}

export function ReviewsPage() {
  const { data, isLoading, error } = useReviews({});

  return (
    <div className="space-y-6 animate-fade-in">
      <SectionHeader eyebrow="Rhythm" title="Reviews" />

      <GenerateWeeklyReview />

      {isLoading ? (
        <TaskListSkeleton count={4} />
      ) : error ? (
        <ErrorState message={(error as Error).message} />
      ) : !data || data.length === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="No reviews yet"
          hint="Weekly and daily reviews will appear here."
        />
      ) : (
        <ReviewsContent reviews={data} />
      )}
    </div>
  );
}

function ReviewsContent({ reviews }: { reviews: Review[] }) {
  const latestWeekly = reviews.find((r) => r.kind === "weekly");

  return (
    <div className="space-y-6">
      {latestWeekly && <WeeklyReviewCard review={latestWeekly} />}

      <HistoryChart reviews={reviews} />

      <div className="space-y-2">
        {reviews.map((review) => (
          <Card key={review.id} className="rounded-2xl border bg-card shadow-card">
            <CardContent className="flex items-center justify-between gap-3 p-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Badge variant={review.kind === "weekly" ? "primary" : "neutral"}>
                    {review.kind === "weekly" ? "Weekly" : "Daily"}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {formatDue(review.periodStart)}
                  </span>
                </div>
                <p className="mt-1 truncate text-sm text-foreground">{reviewSummary(review)}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
