import { Link } from "react-router-dom";

import { useGoals } from "@/hooks/useGoals";
import { useBrainProposals } from "@/hooks/useBrainProposals";
import { ProgressRing } from "@/components/shared/ProgressRing";
import { SectionHeader } from "@/components/shared/SectionHeader";

export function ProgressPulse() {
  const { data: goals } = useGoals();
  const { data: proposals } = useBrainProposals({ status: "pending", limit: 1 });
  const top = (goals ?? []).slice(0, 3);
  const proposal = proposals?.[0];

  if (top.length === 0 && !proposal) return null;

  return (
    <section>
      <SectionHeader
        eyebrow="Signals"
        title="Progress pulse"
        action={
          <Link to="/goals" className="text-xs font-medium text-orbit-primary">
            All goals →
          </Link>
        }
      />
      {top.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {top.map((g) => (
            <div
              key={g.id}
              className="flex flex-col items-center gap-2 rounded-2xl border bg-card p-3 text-center shadow-card"
            >
              <ProgressRing value={g.progress} />
              <span className="line-clamp-2 text-xs font-medium text-foreground">{g.title}</span>
            </div>
          ))}
        </div>
      )}
      {proposal && (
        <Link
          to="/brain"
          className="mt-3 flex items-center gap-2 rounded-2xl border border-primary/20 bg-blue-50/60 px-4 py-3 text-sm"
        >
          <span className="font-medium text-foreground">{proposal.title}</span>
          <span className="ml-auto shrink-0 text-xs font-semibold text-orbit-primary">Review →</span>
        </Link>
      )}
    </section>
  );
}
