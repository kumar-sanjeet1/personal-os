import { CalendarDays } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { weekLabel } from "@/lib/dateUtils";
import type { Review } from "@/types/domain";

export function WeeklyReviewCard({ review }: { review: Review }) {
  const summary =
    (review.content as { summary?: string }).summary ?? "Your weekly review is ready.";

  return (
    <Card className="rounded-2xl border-primary/20 bg-blue-50/60 shadow-card">
      <CardContent className="space-y-2 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              This week
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold tracking-tight text-foreground">
              <CalendarDays className="h-3.5 w-3.5 text-orbit-primary" aria-hidden />
              {weekLabel()}
            </div>
          </div>
          {review.approvedAt && <Badge variant="success">Approved</Badge>}
        </div>
        <p className="text-sm leading-relaxed text-foreground/90">{summary}</p>
      </CardContent>
    </Card>
  );
}
