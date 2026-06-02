import { BrainCircuit } from "lucide-react";

import { EmptyState, ErrorState } from "@/components/shared/EmptyState";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { TaskCardSkeleton } from "@/components/shared/TaskCardSkeleton";
import { useBrainProposals } from "@/hooks/useBrainProposals";
import type { Proposal } from "@/types/domain";

import { ProposalCard } from "./ProposalCard";

export function BrainPage() {
  const { data, isLoading, error } = useBrainProposals({});

  return (
    <div className="space-y-6 animate-fade-in">
      <SectionHeader eyebrow="Suggest, then approve" title="Brain Inbox" />

      {isLoading ? (
        <div className="space-y-2">
          <TaskCardSkeleton />
          <TaskCardSkeleton />
          <TaskCardSkeleton />
        </div>
      ) : error ? (
        <ErrorState message={(error as Error).message} />
      ) : !data || data.length === 0 ? (
        <EmptyState
          icon={BrainCircuit}
          title="Inbox zero"
          hint="AI proposals and reschedule suggestions will appear here for your approval."
        />
      ) : (
        <BrainContent proposals={data} />
      )}
    </div>
  );
}

function BrainContent({ proposals }: { proposals: Proposal[] }) {
  const pending = proposals.filter((p) => p.status === "pending");
  const decided = proposals.filter((p) => p.status !== "pending");

  return (
    <div className="space-y-6">
      {pending.length > 0 && (
        <section>
          <SectionHeader eyebrow="Needs review" title="Awaiting your call" />
          <div className="space-y-3">
            {pending.map((p) => (
              <ProposalCard key={p.id} proposal={p} />
            ))}
          </div>
        </section>
      )}

      {decided.length > 0 && (
        <section>
          <SectionHeader eyebrow="Recent decisions" title="Already handled" />
          <div className="space-y-3">
            {decided.map((p) => (
              <ProposalCard key={p.id} proposal={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
