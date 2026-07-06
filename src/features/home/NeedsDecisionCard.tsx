import { Link } from "react-router-dom";
import { ClipboardCheck, ExternalLink } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { useBrainProposals } from "@/hooks/useBrainProposals";
import { useGoals } from "@/hooks/useGoals";
import { useTasks } from "@/hooks/useTasks";
import { needsDecisionItems } from "@/lib/commandCenter";

export function NeedsDecisionCard() {
  const tasks = useTasks();
  const goals = useGoals();
  const proposals = useBrainProposals({ status: "pending", limit: 10 });
  const items = needsDecisionItems({
    tasks: tasks.data ?? [],
    goals: goals.data ?? [],
    proposals: proposals.data ?? [],
  }).slice(0, 5);

  if (tasks.isLoading || goals.isLoading || proposals.isLoading) {
    return (
      <section>
        <SectionHeader eyebrow="Decisions" title="Needs Decision" />
        <Card className="rounded-2xl shadow-card">
          <CardContent className="p-4 text-sm text-muted-foreground">Checking decisions…</CardContent>
        </Card>
      </section>
    );
  }

  if (items.length === 0) return null;

  return (
    <section>
      <SectionHeader eyebrow="Decisions" title="Needs Decision" />
      <div className="space-y-2.5">
        {items.map((item) => (
          <Link
            key={item.id}
            to={item.to}
            className="flex items-center gap-3 rounded-2xl border bg-card px-3.5 py-3 text-sm shadow-card transition-colors hover:border-primary/30 hover:bg-accent/40"
          >
            <ClipboardCheck className="h-4 w-4 shrink-0 text-orbit-primary" aria-hidden />
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold text-foreground">{item.title}</div>
              <div className="text-xs text-muted-foreground">{item.detail}</div>
            </div>
            <Badge variant={item.severity === "warning" ? "warning" : "primary"}>{item.severity}</Badge>
            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        ))}
      </div>
    </section>
  );
}
